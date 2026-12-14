<?hh // strict
require_once(__DIR__.'/../src/MediaPolicy.hack');

function expect(bool $condition, string $message): void {
  if (!$condition) {
    throw new Exception($message);
  }
}

<<__EntryPoint>>
function main(): void {
  expect(
    MediaPolicy::isAllowedUpload('image/jpeg', 1024, null),
    'JPEG image should be accepted',
  );
  expect(
    MediaPolicy::isAllowedUpload('video/mp4', 2048, 60),
    'MP4 video should be accepted',
  );
  expect(
    !MediaPolicy::isAllowedUpload('image/jpeg', 1024, 10),
    'Image duration must be omitted',
  );
  expect(
    !MediaPolicy::isAllowedUpload('video/mp4', 2048, null),
    'Video duration is required',
  );
  expect(
    !MediaPolicy::isAllowedUpload('video/mp4', 2048, 601),
    'Video duration must not exceed ten minutes',
  );
  expect(
    !MediaPolicy::isAllowedUpload('application/octet-stream', 1024, null),
    'Unknown MIME type must be rejected',
  );
  expect(
    !MediaPolicy::isAllowedUpload('image/png', 104857601, null),
    'Uploads above 100 MiB must be rejected',
  );
  echo "Hack media policy checks passed\n";
}
