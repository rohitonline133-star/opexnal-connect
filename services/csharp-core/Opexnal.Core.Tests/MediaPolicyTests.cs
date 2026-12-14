using Opexnal.Core;
using Xunit;

public class MediaPolicyTests
{
    [Fact] public void AcceptsImage() => Assert.True(MediaPolicy.IsValid("image/png", 1024));
    [Fact] public void RejectsUnknownMime() => Assert.False(MediaPolicy.IsValid("application/x-exe", 1024));
    [Fact] public void RequiresVideoDuration() => Assert.False(MediaPolicy.IsValid("video/mp4", 1024));
}