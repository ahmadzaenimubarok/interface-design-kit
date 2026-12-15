<?php
declare(strict_types=1);
require __DIR__ . '/password-store.php';

header('Cache-Control: no-store');
header('Content-Type: text/html; charset=utf-8');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
header('X-Content-Type-Options: nosniff');
if (($_SERVER['REMOTE_USER'] ?? '') !== 'ahmad') { http_response_code(401); exit('Login diperlukan.'); }
$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET','POST'], true)) { header('Allow: GET, POST'); http_response_code(405); exit; }

session_name('peta_password');
session_set_cookie_params(['path'=>'/account/password','secure'=>true,'httponly'=>true,'samesite'=>'Strict']);
ini_set('session.use_strict_mode','1');
session_start();
$_SESSION['csrf'] ??= bin2hex(random_bytes(32));
$csrf = $_SESSION['csrf'];
session_write_close();
$error = '';
$changed = false;
if ($method === 'POST') {
    if (!is_string($_POST['csrf'] ?? null) || !hash_equals($csrf, $_POST['csrf'])) {
        http_response_code(403);
        $error = 'Form sudah tidak berlaku. Muat ulang halaman, lalu coba lagi.';
    } else {
        try {
            foreach (['current_password','new_password','confirm_password'] as $field) {
                if (!is_string($_POST[$field] ?? null)) throw new DomainException('Isi ketiga kolom password.');
            }
            peta_change_password('/var/lib/peta-testing-auth/owner.htpasswd', $_POST['current_password'], $_POST['new_password'], $_POST['confirm_password']);
            $changed = true;
            session_start();
            unset($_SESSION['csrf']);
            session_write_close();
        } catch (DomainException $e) {
            http_response_code(422);
            $error = $e->getMessage();
        } catch (Throwable $e) {
            error_log('Peta password change failed: '.$e::class);
            http_response_code(500);
            $error = 'Password tidak berhasil disimpan. Coba lagi nanti.';
        }
    }
}
$escape = fn(string $value) => htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
?>
<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Ganti password · Peta Testing</title>
<style>
:root{color-scheme:light;font:16px system-ui,sans-serif;background:#f5f6f9;color:#18223a}body{margin:0}main{max-width:26rem;margin:auto;padding:1.25rem}section{background:#fff;border:1px solid #d8deeb;border-radius:12px;padding:1.25rem;margin-top:1rem}h1{font-size:1.55rem;margin:0 0 .65rem}p{line-height:1.55;margin:.45rem 0 .85rem}a{color:#343ab1}form{display:grid;gap:.8rem}.field{display:grid;gap:.3rem;font-weight:600;font-size:.9rem}input{box-sizing:border-box;width:100%;border:1px solid #b4bfd4;border-radius:7px;background:white;color:#18223a;padding:.6rem .7rem;min-height:44px;font-size:1rem}small{color:#485671;line-height:1.5}button,.primary{box-sizing:border-box;border:1px solid #343ab1;border-radius:8px;background:#343ab1;color:white;padding:.65rem .9rem;min-height:44px;font:inherit;font-weight:600;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}button{justify-self:start}button:focus-visible,a:focus-visible,input:focus-visible{outline:2px solid #343ab1;outline-offset:2px}.error{color:#8e1725;background:#fff4f4;border:1px solid #efd1d4;border-radius:7px;padding:.6rem .8rem}
</style></head><body><main>
<a href="/">← Kembali ke peta</a>
<section>
<?php if ($changed): ?>
<h1>Password sudah diganti</h1>
<p role="status">Gunakan password baru saat browser meminta kamu login kembali sebagai <strong>ahmad</strong>.</p>
<p><small>Jika browser masih mengirim password lama, buka Peta Testing di jendela privat dan masukkan password baru.</small></p>
<a href="/" class="primary">Kembali ke Peta Testing</a>
<?php else: ?>
<h1>Ganti password</h1>
<p>Ubah password login Peta Testing untuk <strong>ahmad</strong>.</p>
<?php if ($error !== ''): ?><p role="alert" class="error"><?= $escape($error) ?></p><?php endif; ?>
<form method="post" action="/account/password">
<input type="hidden" name="csrf" value="<?= $escape($csrf) ?>">
<input type="hidden" autocomplete="username" value="ahmad">
<label class="field">Password saat ini<input type="password" name="current_password" autocomplete="current-password" required maxlength="1024"></label>
<label class="field">Password baru<input type="password" name="new_password" autocomplete="new-password" required minlength="12" maxlength="72" aria-describedby="password-help"></label>
<small id="password-help">Minimal 12 karakter. Untuk kata sandi non-ASCII, batasnya 72 byte.</small>
<label class="field">Ulangi password baru<input type="password" name="confirm_password" autocomplete="new-password" required minlength="12" maxlength="72"></label>
<button type="submit">Simpan password</button>
</form>
<?php endif; ?>
</section></main></body></html>
