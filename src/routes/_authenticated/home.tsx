import { useEffect, useRef, useState, useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Heart, Loader2, Send, PlusSquare, Star, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/opexnal/app-shell";
import { OpexnalWordmark } from "@/components/opexnal/logo";
import { CreateActionSheet } from "@/components/opexnal/create-action-sheet";
import { PostCard } from "@/components/opexnal/post-card";
import { StoryTray } from "@/components/opexnal/story-tray";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { FEED_PAGE_SIZE, getHomeFeed } from "@/lib/posts";
import { getStoredSettings } from "@/lib/settings-store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/home")({
  head: () => ({
    meta: [
      { title: "Home Feed — Opexnal" },
      {
        name: "description",
        content: "Your Opexnal home feed of photo and video posts from people you follow.",
      },
      { property: "og:title", content: "Home Feed — Opexnal" },
      {
        property: "og:description",
        content: "Your Opexnal home feed of photo and video posts from people you follow.",
      },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomeFeed,
});

type FeedTab = "for_you" | "following" | "favorites";

function HomeFeed() {
  const { user } = useSession();
  const sentinel = useRef<HTMLDivElement | null>(null);
  const [activeTab, setActiveTab] = useState<FeedTab>("for_you");
  const [refreshing, setRefreshing] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const { data, isLoading, isError, fetchNextPage, hasNextPage, isFetchingNextPage, refetch } =
    useInfiniteQuery({
      queryKey: ["home-feed", user?.id, activeTab === "following" ? "following" : "for_you"],
      enabled: Boolean(user),
      initialPageParam: null as string | null,
      queryFn: ({ pageParam }) =>
        getHomeFeed(
          user!.id,
          pageParam,
          FEED_PAGE_SIZE,
          activeTab === "following" ? "following" : "for_you",
        ),
      getNextPageParam: (last) => last.nextCursor,
    });

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: "400px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const rawPosts = useMemo(() => (data?.pages ?? []).flatMap((page) => page.items), [data?.pages]);
  const posts = useMemo(() => {
    if (activeTab !== "favorites") return rawPosts;
    const favorites = getStoredSettings().favoriteCreators;
    return favorites.length
      ? rawPosts.filter((post) => post.author && favorites.includes(post.author.username))
      : [];
  }, [rawPosts, activeTab]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refetch();
      toast.success("Feed refreshed");
    } catch {
      toast.error("Could not refresh your feed. Please try again.");
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <AppShell
      hideBrandHeader
      header={
        <header className="sticky top-0 z-30 grid h-16 grid-cols-[1fr_auto_1fr] items-center border-b border-border bg-background/95 px-4 backdrop-blur">
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              aria-label="Open create menu"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-secondary"
            >
              <PlusSquare className="h-6 w-6" />
            </button>
          </div>
          <div className="flex min-w-0 items-center justify-center">
            <OpexnalWordmark className="font-[cursive] text-[28px] font-semibold italic leading-none tracking-tight text-[#0758ed] [text-shadow:0_1px_0_rgba(7,88,237,0.12)] after:mx-auto after:mt-1 after:block after:h-[2px] after:w-3/4 after:rounded-full after:bg-[#0758ed]" />
          </div>
          <div className="flex items-center justify-end gap-1">
            <Link
              to="/activity"
              aria-label="Notifications and activity"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-secondary"
            >
              <Heart className="h-6 w-6" />
            </Link>
            <Link
              to="/messages"
              aria-label="Direct Messages"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-secondary"
            >
              <Send className="h-6 w-6" />
            </Link>
          </div>
        </header>
      }
    >
      <div className="sticky top-16 z-20 flex items-center justify-between border-b border-border bg-background/95 px-4 py-2 backdrop-blur">
        <div className="flex gap-1 rounded-xl border border-border bg-surface p-0.5">
          {(
            [
              { id: "for_you", label: "For You" },
              { id: "following", label: "Following" },
              { id: "favorites", label: "Favorites" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-pressed={activeTab === tab.id}
              className={cn(
                "rounded-lg px-3 py-1 text-xs font-semibold transition-all",
                activeTab === tab.id
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {activeTab === "favorites" && (
            <Link
              to="/close-friends"
              className="flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
            >
              <Star className="h-3 w-3" />
              Manage
            </Link>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
            aria-label="Refresh feed"
          >
            <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin text-primary")} />
          </button>
        </div>
      </div>

      {user && <StoryTray viewerId={user.id} />}
      <CreateActionSheet open={createOpen} onClose={() => setCreateOpen(false)} />}

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
        </div>
      ) : isError ? (
        <p className="px-4 py-16 text-center text-sm text-muted-foreground" role="alert">
          We couldn&apos;t load your feed. Use refresh to try again.
        </p>
      ) : posts.length === 0 ? (
        <div className="mx-auto flex max-w-sm flex-col items-center gap-4 px-6 py-16 text-center">
          <div className="brand-gradient-bg flex h-14 w-14 items-center justify-center rounded-2xl text-primary-foreground shadow-md">
            <PlusSquare className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-bold text-foreground">
            {activeTab === "favorites"
              ? "No Posts from Favorites Yet"
              : activeTab === "following"
                ? "No Posts from People You Follow Yet"
                : "Welcome to Opexnal"}
          </h2>
          <p className="text-xs text-muted-foreground">
            {activeTab === "favorites"
              ? "Add favorite creators to see their posts highlighted right here."
              : "Follow creators on Explore or share your first post with photos and videos."}
          </p>
          <div className="flex w-full flex-col gap-2 pt-2">
            {activeTab === "favorites" ? (
              <Button
                asChild
                className="brand-gradient-bg w-full rounded-xl text-xs font-semibold text-primary-foreground"
              >
                <Link to="/close-friends">Manage Favorites</Link>
              </Button>
            ) : (
              <>
                <Button
                  asChild
                  className="brand-gradient-bg w-full rounded-xl text-xs font-semibold text-primary-foreground"
                >
                  <Link to="/create">Create First Post</Link>
                </Button>
                <Button asChild variant="surface" className="w-full rounded-xl text-xs">
                  <Link to="/explore">Explore Creators</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div>
          {posts.map((post) => (
            <PostCard key={post.id} post={post} viewerId={user?.id ?? null} />
          ))}
          <div ref={sentinel} className="h-8" />
          {isFetchingNextPage && (
            <div className="flex justify-center py-4">
              <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
            </div>
          )}
          {!hasNextPage && (
            <p className="py-8 text-center text-xs text-muted-foreground">
              You&apos;re all caught up on Opexnal! ✨
            </p>
          )}
        </div>
      )}
    </AppShell>
  );
}
