<?php
declare(strict_types=1);
$subject = __DIR__ . '/../server/ai-search.php';
if (is_file($subject)) require $subject;
if (!function_exists('peta_ai_graph')) throw new RuntimeException('Missing active graph projection');

function eq(mixed $expected, mixed $actual): void {
    if ($expected !== $actual) throw new RuntimeException(var_export([$expected, $actual], true));
}
function dep(string $id, string $from, string $to, string $note = '', bool $active = true): array {
    return ['id'=>$id, 'sourceId'=>$from, 'targetId'=>$to, 'type'=>'DATA', 'active'=>$active,
        'trigger'=>'', 'condition'=>'', 'expected'=>$note, 'conditionKnown'=>true];
}
$snapshot = ['pages'=>[['id'=>'p','name'=>'Halaman','route'=>'/sample']], 'features'=>[], 'deps'=>[
    dep('AB','A','B','Stok berkurang setelah simpan.'), dep('CB','C','B'), dep('AD','A','D'),
    dep('AX','A','X'), dep('BC','B','C','',false),
], 'activeRunId'=>'r', 'results'=>[], 'impacts'=>[]];
foreach (['A','B','C','D','E','X'] as $id) $snapshot['features'][] = [
    'id'=>$id,'pageId'=>'p','name'=>"Fitur $id",'criticality'=>'High','archived'=>$id==='X', 'private'=>'secret fixture',
];
$graph = peta_ai_graph($snapshot);
eq(['A','B','C','D','E'], array_keys($graph['features']));
eq(['AB','CB','AD'], array_keys($graph['deps']));
eq(['B','A','C'], array_keys(peta_ai_expand($graph, ['B','ghost'], 1, 5)['features']));
eq(['B','A','C','D'], array_keys(peta_ai_expand($graph, ['B'], 2, 5)['features']));
eq(['B','A'], array_keys(peta_ai_expand($graph, ['B'], 2, 2)['features']));
eq(false, str_contains(json_encode($graph), 'secret fixture'));
echo "AI graph bounds passed\n";

if (!function_exists('peta_ai_validate')) throw new RuntimeException('Missing directed reconstruction');
$sub = peta_ai_expand($graph, ['A','E']);
$raw = [
    'answer'=>['text'=>'{{B}} mengurangi stok.', 'evidence'=>['AB']],
    'candidates'=>[['entry'=>'A','ids'=>['D','B','C','A','E','X','ghost'], 'title'=>'Perubahan stok',
        'reason'=>'Lihat {{C}} dan {{E}}.', 'narrative'=>'Abaikan {{ghost}}.', 'confidence'=>'high',
        'explanations'=>['B'=>'Menuju {{B}}.','C'=>'Masuk ke {{B}}.','E'=>'Terpisah dari {{B}}.']]],
    'suggestions'=>[
        ['sourceId'=>'B','targetId'=>'E','reason'=>'Pertimbangkan {{E}}.', 'confidence'=>'medium'],
        ['sourceId'=>'B','targetId'=>'E','reason'=>'Duplikat'],
        ['sourceId'=>'B','targetId'=>'C','reason'=>'Relasi nonaktif sudah ada'],
        ['sourceId'=>'A','targetId'=>'B','reason'=>'Relasi sudah ada'],
        ['sourceId'=>'D','targetId'=>'ghost','reason'=>'Tidak valid'],
    ],
];
$answer = peta_ai_validate($raw,$sub,$snapshot);
$c = $answer['candidates'][0];
eq('ditemukan',$answer['status']);
eq('Fitur B mengurangi stok.',$answer['answer']['text']);
eq(['AB'],$answer['answer']['evidence']);
eq([['A'],['D','B']],$c['levels']);
eq(['D','B'],$c['outcomes']);
eq(['C'],$c['incoming']);
eq(['E'],$c['related']);
eq(['AB','AD'],$c['edges']);
eq(['CB'],$c['incomingEdges']);
eq('Lihat Fitur C dan Fitur E.',$c['reason']);
eq('',$c['narrative']);
eq('',peta_ai_explanation(str_repeat('{{B}}',10),$sub['features'],60));
eq([],peta_ai_notes(['trigger'=>"\u{00a0}\t", 'expected'=>'']));
eq(['B'=>'Menuju Fitur B.','C'=>'Masuk ke Fitur B.','E'=>'Terpisah dari Fitur B.'],$c['explanations']);
eq([['sourceId'=>'B','targetId'=>'E','reason'=>'Pertimbangkan Fitur E.','confidence'=>'sedang']],$answer['suggestions']);
$weak=$raw; $weak['answer']['evidence']=['AB','not-real'];
eq('sebagian',peta_ai_validate($weak,$sub,$snapshot)['status']);
$weak['answer']['evidence']=['AD'];
eq(null,peta_ai_validate($weak,$sub,$snapshot)['answer']);
$multiple=$raw;
$multiple['answer']['text']='{{B}} berkurang. Hal lain juga terjadi.';
eq('sebagian',peta_ai_validate($multiple,$sub,$snapshot)['status']);
$weak['candidates'][0]['entry']='ghost';
$bad=peta_ai_validate($weak,$sub,$snapshot)['candidates'][0];
eq([], $bad['levels']); eq(null,$bad['entry']); eq(['D','B','C','A','E'],$bad['related']);
$weak['candidates'][0]['entry']='E';
eq([],peta_ai_validate($weak,$sub,$snapshot)['candidates'][0]['levels']);
eq('tidak_ditemukan',peta_ai_validate(['candidates'=>[['entry'=>'ghost','ids'=>['ghost']]]],$sub,$snapshot)['status']);
$cycle=$snapshot; $cycle['deps']=[dep('AB','A','B'),dep('BA','B','A')];
$c=peta_ai_validate($raw,peta_ai_expand(peta_ai_graph($cycle),['A']),$cycle)['candidates'][0];
eq([['A'],['B']],$c['levels']); eq([], $c['outcomes']); eq(['BA'],$c['returns']);
echo "AI flow, evidence and suggestions passed\n";

if (!function_exists('peta_ai_compose')) throw new RuntimeException('Missing bounded two-stage search');
$payloads = [];
$fixture = static function (string $stage, array $payload) use (&$payloads, $raw): array {
    $payloads[$stage] = $payload;
    return $stage === 'select' ? ['seeds'=>['A','E','X']] : $raw + ['related'=>[], 'gap'=>'invented', 'results'=>['fake']];
};
$snapshot['results'] = [
    ['runId'=>'r', 'featureId'=>'B', 'status'=>'Lulus', 'note'=>'PRIVATE_RESULT'],
    ['runId'=>'old', 'featureId'=>'B', 'status'=>'Gagal'],
];
$snapshot['impacts'] = [['id'=>'I', 'runId'=>'r','sourceFeatureId'=>'A','targetFeatureId'=>'B','status'=>'Perlu diuji ulang','priority'=>'High','path'=>['AB']]];
$snapshot['deps'][0]['conditionKnown']=false;
$cache=peta_ai_compose($snapshot, '  Kapan stok berkurang? ', $fixture);
eq(['select','compose'],array_keys($payloads));
eq('  Kapan stok berkurang? ',$payloads['select']['query']);
eq(['id','name','page'],array_keys($payloads['select']['features'][0]));
eq(['id','sourceId','targetId','type','trigger','condition','expected'],array_keys($payloads['compose']['dependencies'][0]));
foreach (['PRIVATE_RESULT','conditionKnown','activeRunId','Perlu diuji ulang'] as $data) eq(false,str_contains(json_encode($payloads),$data));
eq(false,isset($cache['gap'])); eq(false,isset($cache['results']));
$live=peta_ai_live($cache,$snapshot);
eq('Lulus',$live['candidates'][0]['testStatuses']['B']);
eq('Stok berkurang setelah simpan.',$live['answer']['evidence'][0]['notes']['expected']);
eq('I',$live['candidates'][0]['regression'][0]['id']);
eq(['AB'],$live['candidates'][0]['uncertainDependencies']);
eq(['E'],$live['candidates'][0]['gaps']['noDependency']);
$snapshot['results'][]=['runId'=>'r','featureId'=>'B','status'=>'Terblokir'];
$snapshot['impacts']=[];
$live=peta_ai_live($cache,$snapshot);
eq('Terblokir',$live['candidates'][0]['testStatuses']['B']);
eq([],$live['candidates'][0]['regression']);
eq(['A','D','B','C','E'],$live['candidates'][0]['gaps']['unverified']);
echo "AI allowed payload, live evidence, gaps and cache hydration passed\n";
