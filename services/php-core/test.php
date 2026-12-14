<?php
declare(strict_types=1);
require_once __DIR__ . '/MediaPolicy.php';

use Opexnal\MediaPolicy;

assert(MediaPolicy::isValid('image/png', 1024));
assert(!MediaPolicy::isValid('application/x-exe', 1024));
assert(!MediaPolicy::isValid('video/mp4', 1024));
assert(MediaPolicy::isValid('video/mp4', 1024, 30));
echo "Opexnal PHP media policy tests passed\n";
