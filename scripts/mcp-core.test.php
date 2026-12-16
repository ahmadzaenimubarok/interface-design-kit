<?php
declare(strict_types=1);
require __DIR__ . '/../server/mcp-core.php';

function same(mixed $expected, mixed $actual): void {
    if ($expected !== $actual) throw new RuntimeException('Unexpected result: ' . json_encode([$expected, $actual]));
}
$state = ['pages' => [['id'=>'P-001','name'=>'Operator','route'=>'/operator']], 'features' => [['id'=>'F-001','name'=>'Ubah skor','pageId'=>'P-001']], 'deps'=>[], 'results'=>[], 'impacts'=>[], 'revisions'=>[]];
$input = ['summary'=>'Skor', 'pages'=>[['ref'=>'p','name'=>'Publik','route'=>'/skor','evidence'=>'routes.php:12']], 'features'=>[['ref'=>'sync','page'=>'p','name'=>'Sinkron skor','evidence'=>'src/public.ts:42']], 'dependencies'=>[['source'=>'F-001','target'=>'sync','type'=>'EVENT','expected'=>'Skor tampil otomatis','evidence'=>'src/public.ts:42']]];
$next = mcp_apply_proposal($state, mcp_proposal($input));
same('P-002', $next['features'][1]['pageId']);
same('F-002', $next['deps'][0]['targetId']);
same('src/public.ts:42', $next['deps'][0]['sourceEvidence']);
same([], $next['results']);
same(false, $next['deps'][0]['conditionKnown']);
foreach ([array_replace($input, ['features'=>[['ref'=>'sync','page'=>'outside','name'=>'Sinkron skor','evidence'=>'a:1']]]), array_replace($input, ['features'=>[['ref'=>'sync','page'=>'p','name'=>'Duplikat']]]), array_replace($input, ['features'=>[['ref'=>'sync','page'=>'P-001','name'=>'UBAH skor','evidence'=>'a:1']]])] as $bad) {
    try { mcp_apply_proposal($state, mcp_proposal($bad)); }
    catch (DomainException) { continue; }
    throw new RuntimeException('Invalid or duplicate proposal was accepted');
}
echo "MCP proposal: approval materialization, no synthetic tests, invalid/duplicate input rejected\n";

$tested=$next;
$tested['activeRunId']='RUN-12';
$tested['features'][]=['id'=>'F-003','name'=>'Riwayat','pageId'=>'P-001'];
$tested['results']=[
    ['runId'=>'RUN-12','featureId'=>'F-001','status'=>'Lulus','note'=>'Catatan lama'],
    ['runId'=>'RUN-12','featureId'=>'F-001','status'=>'Gagal','note'=>'Slot tidak tersedia'],
    ['runId'=>'RUN-12','featureId'=>'F-002','status'=>'Lulus','note'=>'   '],
    ['runId'=>'RUN-11','featureId'=>'F-001','status'=>'Lulus','note'=>'Putaran berbeda'],
    ['runId'=>'RUN-11','featureId'=>'F-003','status'=>'Gagal','note'=>'Jangan dibawa ke putaran aktif'],
];
$map=mcp_visible_map($tested);
same('RUN-12',$map['activeRunId'] ?? null);
same(['Gagal','Lulus','Belum diuji'],array_column($map['features'],'status'));
same(['Slot tidak tersedia',null,null],array_column($map['features'],'reason'));
same(null,mcp_visible_map($state)['activeRunId']);
same('Belum diuji',mcp_visible_map($state)['features'][0]['status']);
echo "MCP feature status: active run, latest entry, optional reason, untested fallback\n";

$archived=$next;
$archived['features'][0]['archived']=true;
$archived['deps'][0]['active']=false;
$map=mcp_visible_map($archived);
same(['F-002'],array_column($map['features'],'id'));
same([], $map['dependencies']);
$sameName=['summary'=>'Tambahkan kembali', 'features'=>[['ref'=>'replacement','page'=>'P-001','name'=>'Ubah skor','evidence'=>'a:1']]];
$restored=mcp_apply_proposal($archived,mcp_proposal($sameName));
same('F-003',$restored['features'][2]['id']);
same(true,$restored['features'][0]['archived']);
$badLink=['summary'=>'Relasi arsip', 'dependencies'=>[['source'=>'F-001','target'=>'F-002','type'=>'EVENT','expected'=>'Tampil','evidence'=>'a:1']]];
try { mcp_apply_proposal($archived,mcp_proposal($badLink)); }
catch (DomainException) { echo "MCP archive: hidden from map, IDs preserved, links to deleted features rejected\n"; exit(0); }
throw new RuntimeException('Dependency to archived feature was accepted');
