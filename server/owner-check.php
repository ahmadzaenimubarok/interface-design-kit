<?php
declare(strict_types=1);
require __DIR__ . '/owner-session.php';

header('Cache-Control: no-store');
http_response_code(peta_owner_is_logged_in() ? 204 : 401);
