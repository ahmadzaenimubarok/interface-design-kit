<?php
declare(strict_types=1);

const PETA_OWNER_COOKIE = 'peta_owner';
const PETA_OWNER_SESSION_TTL = 8 * 3600;

function peta_owner_hash(): ?string {
    $entry = @file_get_contents('/var/lib/peta-testing-auth/owner.htpasswd');
    return is_string($entry) && preg_match('/\Aahmad:(\$(?:6|2y)\$[^:\r\n]+)\n?\z/D', $entry, $m) ? $m[1] : null;
}

function peta_verify_login(string $username, string $password, string $hash): bool {
    if ($password === '' || strlen($password) > 1024 || str_contains($password, "\0")) return false;
    // Bcrypt compares at most 72 bytes; the change-password form never accepts longer bcrypt passwords.
    if (str_starts_with($hash, '$2y$') && strlen($password) > 72) return false;
    return password_verify($password, $hash) && $username === 'ahmad';
}

function peta_new_claim(string $hash, int $now): array {
    return ['owner_issued_at' => $now, 'owner_credential' => hash('sha256', $hash)];
}

function peta_claim_valid(array $session, ?string $hash, int $now): bool {
    $created = $session['owner_issued_at'] ?? null;
    $credential = $session['owner_credential'] ?? null;
    return $hash !== null && is_int($created) && $created <= $now && $now - $created < PETA_OWNER_SESSION_TTL
        && is_string($credential) && hash_equals(hash('sha256', $hash), $credential);
}

function peta_session_open(bool $readOnly = false): bool {
    session_name(PETA_OWNER_COOKIE);
    session_save_path('/var/lib/peta-testing-sessions');
    session_cache_limiter('');
    ini_set('session.gc_maxlifetime', (string) PETA_OWNER_SESSION_TTL);
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_set_cookie_params(['path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
    return session_start(['read_and_close' => $readOnly]);
}

function peta_owner_is_logged_in(): bool {
    $cookie = $_COOKIE[PETA_OWNER_COOKIE] ?? null;
    if (!is_string($cookie) || !preg_match('/^[A-Za-z0-9,-]{20,128}$/D', $cookie)) return false;
    return peta_session_open(true) && peta_claim_valid($_SESSION, peta_owner_hash(), time());
}

function peta_session_destroy(): void {
    $_SESSION = [];
    session_destroy();
    setcookie(PETA_OWNER_COOKIE, '', ['expires'=>1,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
}
