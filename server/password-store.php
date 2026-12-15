<?php
declare(strict_types=1);

function peta_change_password(string $file, string $current, string $password, string $confirm): void {
    if (!mb_check_encoding($password, 'UTF-8') || mb_strlen($password) < 12 || strlen($password) > 72) {
        throw new DomainException('Password baru harus minimal 12 karakter dan maksimal 72 byte.');
    }
    if (preg_match('/[\x00-\x1f\x7f]/', $password)) throw new DomainException('Password baru tidak boleh mengandung karakter kontrol.');
    if ($password !== $confirm) throw new DomainException('Konfirmasi password baru tidak cocok.');
    if ($current === '' || strlen($current) > 1024 || str_contains($current, "\0")) throw new DomainException('Password saat ini tidak cocok.');

    $dir = dirname($file);
    $lock = fopen($dir . '/owner-password.lock', 'c');
    if ($lock === false) throw new RuntimeException('Credential lock could not be opened');
    $tmp = null;
    try {
        if (!flock($lock, LOCK_EX)) throw new RuntimeException('Credential lock could not be acquired');
        clearstatcache(true, $file);
        $stored = file_get_contents($file);
        $group = filegroup($file);
        if ($stored === false || $group === false || !preg_match('/\Aahmad:(\$(?:6|2y)\$[^:\r\n]+)\n?\z/D', $stored, $match)) {
            throw new RuntimeException('Unexpected credential store format');
        }
        if (!password_verify($current, $match[1])) throw new DomainException('Password saat ini tidak cocok.');
        if (password_verify($password, $match[1])) throw new DomainException('Password baru harus berbeda dari password saat ini.');
        $hash = password_hash($password, PASSWORD_BCRYPT);
        $entry = 'ahmad:' . $hash . "\n";
        $tmp = tempnam($dir, '.owner-password-');
        if ($tmp === false || dirname($tmp) !== $dir || filegroup($tmp) !== $group) {
            throw new RuntimeException('Credential staging file has unexpected location or group');
        }
        $stage = fopen($tmp, 'wb');
        if ($stage === false) throw new RuntimeException('Credential staging file could not be opened');
        try {
            if (fwrite($stage, $entry) !== strlen($entry) || !fflush($stage) || !fsync($stage)) {
                throw new RuntimeException('New credential could not be written');
            }
        } finally { fclose($stage); }
        if (!chmod($tmp, 0640) || !rename($tmp, $file)) throw new RuntimeException('Credential replacement failed');
        $tmp = null;
    } finally {
        if (is_string($tmp) && is_file($tmp)) unlink($tmp);
        fclose($lock);
    }
}
