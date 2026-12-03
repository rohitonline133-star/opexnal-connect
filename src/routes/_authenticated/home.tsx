import { useEffect, useRef, useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Heart, Loader2, Send, PlusSquare } from "lucide-react";
import { AppShell } from "@/components/opexnal/app-shell";
import { OpexnalWordmark } from "@/components/opexnal/logo";
import { PostCard } from "@/components/opexnal/post-card";
import { StoryTray } from "@/components/opexnal/story-tray";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { FEED_PAGE_SIZE, getHomeFeed } from "@/lib/posts";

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

function HomeFeed() {
  const { user } = useSession();
  const sentinel = useRef<HTMLDivElement | null>(null);

  const { data, isLoading, isError, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      queryKey: ["home-feed", user?.id, "for_you"],
      enabled: Boolean(user),
      initialPageParam: null as string | null,
      queryFn: ({ pageParam }) =>
        getHomeFeed(
          user!.id,
          pageParam,
          FEED_PAGE_SIZE,
          "for_you",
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

  const posts = rawPosts;

  return (
    <AppShell
      header={
        <header className="sticky top-0 z-30 grid h-16 grid-cols-[1fr_auto_1fr] items-center border-b border-border bg-background/95 px-4 backdrop-blur">
          <div className="flex items-center justify-start">
            <Link
              to="/create"
              aria-label="Create post"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-secondary"
            >
              <PlusSquare className="h-6 w-6" />
            </Link>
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
      {user && <StoryTray viewerId={user.id} />}

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
        </div>
      ) : isError ? (
        <p className="px-4 py-16 text-center text-sm text-muted-foreground" role="alert">
          We couldn&apos;t load your feed. Pull down or try again in a moment.
        </p>
      ) : posts.length === 0 ? (
        <div className="flex flex-col items-center gap-4 px-6 py-16 text-center max-w-sm mx-auto">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl brand-gradient-bg text-primary-foreground shadow-md">
            <PlusSquare className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-bold text-foreground">
            Welcome to Opexnal
          </h2>
          <p className="text-xs text-muted-foreground">
            Follow creators on Explore or share your first post with photos, videos, and AI magic captions.
          </p>
          <div className="flex flex-col w-full gap-2 pt-2">
            <>
              <Button
                asChild
                className="w-full brand-gradient-bg text-primary-foreground font-semibold rounded-xl text-xs"
              >
                <Link to="/create">Create First Post</Link>
              </Button>
              <Button asChild variant="surface" className="w-full rounded-xl text-xs">
                <Link to="/explore">Explore Creators</Link>
              </Button>
            </>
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
