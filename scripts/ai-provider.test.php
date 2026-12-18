<?php
declare(strict_types=1);
require __DIR__ . '/../server/ai-search.php';
$file = __DIR__ . '/../server/ai-provider.php';
if (is_file($file)) require $file;
if (!function_exists('peta_ai_destination')) throw new RuntimeException('Missing destination validation and settings store');

function check(bool $ok): void { if (!$ok) throw new RuntimeException('Check failed: '.debug_backtrace(DEBUG_BACKTRACE_IGNORE_ARGS,1)[0]['line']); }
function rejects(callable $fn, string $kind): void {
    try { $fn(); } catch (PetaAiError $e) { check($e->kind === $kind); return; }
    throw new RuntimeException("Expected $kind");
}
$host='provider.example';
$resolve=static fn(string $name): array => $name==='provider.example' ? ['1.1.1.1','2606:4700::1111'] : [];
$base=['provider'=>'openai','endpoint'=>"https://$host:443/v1",'model'=>'test','apiKey'=>'fixture-only-1234','temperature'=>0.2,'maxTokens'=>1000,'language'=>'Indonesia','dailyLimit'=>20];
$d = peta_ai_destination($base, [$host], $resolve);
check($d === ['url'=>"https://$host/v1/chat/completions", 'resolve'=>"$host:443:1.1.1.1,[2606:4700::1111]"]);
foreach (['http://provider.example','https://provider.example:444','https://a:b@provider.example','https://provider.example/?key=abc','https://provider.example/#x','https://other.example','https://provider.example/../v1','https://provider.example/%2f'] as $url) {
    rejects(fn()=>peta_ai_destination(array_replace($base,['endpoint'=>$url]),[$host],$resolve),'destination');
}
foreach (['127.0.0.1','10.0.0.1','172.16.0.1','192.168.0.1','169.254.169.254','100.100.100.200','::1','fc00::1','fe80::1','::ffff:127.0.0.1','64:ff9b::a9fe:a9fe','2002:7f00:1::1'] as $ip) {
    rejects(fn()=>peta_ai_destination($base,[$host],fn()=>['1.1.1.1',$ip]),'destination');
}
$cloud=['provider'=>'cloudflare','accountId'=>str_repeat('a',32),'model'=>'@cf/test/model'];
check(str_starts_with(peta_ai_destination($cloud,[],fn()=>['1.1.1.1'])['url'],'https://api.cloudflare.com/client/v4/accounts/'));
rejects(fn()=>peta_ai_destination(array_replace($cloud,['accountId'=>'bad']),[],fn()=>['1.1.1.1']),'destination');
check(peta_ai_decode('{"seeds":["A"]}',$base['apiKey'])===['seeds'=>['A']]);
foreach (['not json','[]','{"value":"fixture-only-1234"}'] as $raw) rejects(fn()=>peta_ai_decode($raw,$base['apiKey']),'invalid_output');
$testDir = $argv[1] ?? throw new RuntimeException('Pass isolated test directory');
$config=$testDir.'/config.json';
peta_ai_save($config,$base,[$host],$resolve);
check(fileperms($config) % 512 === 0640);
peta_ai_save($config,array_replace($base,['apiKey'=>'','model'=>'updated']),[$host],$resolve);
$stored=peta_ai_load($config);
check($stored['apiKey']===$base['apiKey'] && $stored['model']==='updated');
$view=peta_ai_public_settings($stored);
check($view['ready'] && $view['keyMask']==='••••1234' && !array_key_exists('apiKey',$view));
rejects(fn()=>peta_ai_save($config,array_replace($base,['endpoint'=>'https://other.example']),[$host],$resolve),'destination');
check(peta_ai_load($config)===$stored);
check(peta_ai_settings_hash($stored)===peta_ai_settings_hash(array_replace($stored,['apiKey'=>'other-key-storage-only','dailyLimit'=>22])));
check(peta_ai_settings_hash($stored)!==peta_ai_settings_hash(array_replace($stored,['temperature'=>0.8])));
peta_ai_take_quota($testDir, 1, '2026-01-01');
rejects(fn()=>peta_ai_take_quota($testDir, 1, '2026-01-01'),'quota');
peta_ai_take_quota($testDir, 1, '2026-01-02');
echo "AI destination policy, strict response, masked atomic config and daily quota passed\n";
