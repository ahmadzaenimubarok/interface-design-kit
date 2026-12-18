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
    return array_replace($raw, ['intent'=>'effect', 'related'=>[], 'gap'=>'invented', 'results'=>['fake']]);
};
$snapshot['results'] = [
    ['runId'=>'r', 'featureId'=>'B', 'status'=>'Lulus', 'note'=>'PRIVATE_RESULT'],
    ['runId'=>'old', 'featureId'=>'B', 'status'=>'Gagal'],
];
$snapshot['impacts'] = [['id'=>'I', 'runId'=>'r','sourceFeatureId'=>'A','targetFeatureId'=>'B','status'=>'Perlu diuji ulang','priority'=>'High','path'=>['AB']]];
$snapshot['deps'][0]['conditionKnown']=false;
$cache=peta_ai_compose($snapshot, '  Kapan stok berkurang? ', $fixture);
eq(['interpret'],array_keys($payloads));
eq('  Kapan stok berkurang? ',$payloads['interpret']['query']);
eq(['id','name','page'],array_keys($payloads['interpret']['features'][0]));
eq(['id','sourceId','targetId','type','trigger','condition','expected'],array_keys($payloads['interpret']['dependencies'][0]));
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

// Two domains share generic labels; only the dependency notes carry the effect vocabulary.
$domains = ['pages'=>[['id'=>'P1','name'=>'Keanggotaan koperasi'],['id'=>'P2','name'=>'Pendaftaran acara']],
    'features'=>[], 'deps'=>[], 'activeRunId'=>'r', 'results'=>[], 'impacts'=>[]];
foreach (['K1'=>['P1','Buka formulir'], 'K2'=>['P1','Kirim data'], 'K3'=>['P1','Periksa berkas'],
    'K4'=>['P1','Keputusan'], 'K5'=>['P1','Dasbor'], 'K6'=>['P1','Verifikasi manual'],
    'E1'=>['P2','Buka formulir'], 'E2'=>['P2','Kirim data'], 'E3'=>['P2','Dasbor']] as $id=>[$pageId,$name]) {
    $domains['features'][] = compact('id','pageId','name');
}
$domains['deps'] = [dep('DK12','K1','K2'), dep('DK23','K2','K3'), dep('DK34','K3','K4'),
    dep('DK45','K4','K5','Plafon pinjaman terbuka.' ) + [], dep('DK36','K3','K6'), dep('DK65','K6','K5'),
    dep('DE12','E1','E2'), dep('DE23','E2','E3'), dep('DISABLED','E2','K5','Plafon pinjaman',false)];
$domains['deps'][3]['trigger'] = 'Petugas mengetuk setujui.';
$domains['deps'][3]['condition'] = 'Jika agunan tercatat.';
$domains['deps'][3]['private'] = 'PRIVATE_DEP';
for ($i = 0; $i < 100; $i++) $domains['features'][] = ['id'=>'J'.$i,'pageId'=>'P2','name'=>'Buka formulir'];
$context = null;
peta_ai_compose($domains, 'Kapan plafon pinjaman terbuka kalau agunan tercatat?',
    static function ($stage, $payload) use (&$context) {
        $context = $payload;
        return ['seeds'=>[], 'intent'=>'effect', 'candidates'=>[], 'related'=>[], 'suggestions'=>[]];
    });
eq('DK45', $context['dependencies'][0]['id'] ?? null);
eq('Petugas mengetuk setujui.', $context['dependencies'][0]['trigger']);
eq('Jika agunan tercatat.', $context['dependencies'][0]['condition']);
eq('Plafon pinjaman terbuka.', $context['dependencies'][0]['expected']);
eq(true, count($context['features']) <= 40);
eq(false, str_contains(json_encode($context), 'PRIVATE_DEP'));
eq(false, str_contains(json_encode($context), 'DISABLED'));
echo "Bounded note-first retrieval passed\n";

$calls = 0;
$route = peta_ai_compose($domains, 'Gimana urutan jadi anggota koperasi?', static function ($stage, $payload) use (&$calls) {
    $calls++;
    return ['intent'=>'flow','seeds'=>[], 'answer'=>null, 'related'=>[], 'suggestions'=>[],
        'candidates'=>[['entry'=>'K1','goals'=>['K5'],'title'=>'Gabung koperasi','confidence'=>'high']]];
});
eq('ditemukan', $route['status']);
eq(1, $calls);
eq([['K1'],['K2'],['K3'],['K4','K6'],['K5']], $route['candidates'][0]['levels']);
eq(['DK12','DK23','DK34','DK36','DK45','DK65'], $route['candidates'][0]['edges']);
eq(['K5'], $route['candidates'][0]['outcomes']);
echo "Anchor-only reconstruction of long branched flow passed\n";

$domains['deps'][] = dep('DK32','K3','K2');
$domains['deps'][] = dep('AFTER','K5','E3');
$ask = static fn($goals, $other = []) => peta_ai_live(peta_ai_compose($domains, 'alur anggota koperasi',
    static fn() => ['intent'=>'flow','answer'=>null,'related'=>[],'suggestions'=>[],
        'candidates'=>[['entry'=>'K1','goals'=>$goals], ...$other]]), $domains);
$complete = $ask(['K5']);
eq(['DK32'], $complete['candidates'][0]['returns']);
eq(false, in_array('AFTER', $complete['candidates'][0]['edges'], true));
eq('Jika agunan tercatat.', array_column($complete['candidates'][0]['relations'], 'notes', 'id')['DK45']['condition']);
$partial = $ask(['E1']);
eq('sebagian', $partial['status']);
eq(['E1'], $partial['candidates'][0]['missingGoals']);
eq([], $partial['candidates'][0]['outcomes']);
eq(true, in_array('DK12', $partial['candidates'][0]['edges'], true));
$ambiguous = $ask(['K5'], [['entry'=>'E1','goals'=>['E3']]]);
eq('sebagian', $ambiguous['status']);
eq(2, count($ambiguous['candidates']));
echo "Cycle, goal boundary, graph notes, partial and ambiguous flow passed\n";

function trace_fixture(int $length): array {
    $map = ['pages'=>[['id'=>'p','name'=>'Provisioning']], 'features'=>[], 'deps'=>[],
        'activeRunId'=>'r', 'results'=>[], 'impacts'=>[]];
    for ($i = 0; $i < $length; $i++) {
        $map['features'][] = ['id'=>"NODE-$i", 'pageId'=>'p',
            'name'=>$i === 0 ? 'Request intake' : ($i === $length - 1 ? 'Workspace ready' : 'Intermediate step')];
        if ($i) $map['deps'][] = dep("DEP-$i", 'NODE-'.($i-1), "NODE-$i");
    }
    return peta_ai_compose($map, 'route from request intake to workspace ready', static function ($stage, $context) use ($length) {
        eq(true, count($context['features']) < $length);
        return ['intent'=>'flow', 'answer'=>null, 'candidates'=>[['entry'=>'NODE-0', 'goals'=>['NODE-'.($length - 1)]]],
            'related'=>[], 'suggestions'=>[]];
    });
}
$long = trace_fixture(54);
eq('ditemukan', $long['status']);
eq(54, count($long['candidates'][0]['levels']));
$limited = trace_fixture(67);
eq('sebagian', $limited['status']);
eq(true, $limited['candidates'][0]['bounded']);
eq(64, count($limited['candidates'][0]['levels']));
eq(['NODE-66'], $limited['candidates'][0]['missingGoals']);
echo "Server traverses beyond provider context and stops at the node budget\n";

// A shared entry has a login shortcut as well as enrollment; setup is not the final goal.
$journey = ['pages'=>[['id'=>'P','name'=>'Workshop member portal']], 'features'=>[], 'deps'=>[],
    'activeRunId'=>'r', 'results'=>[], 'impacts'=>[]];
foreach (['HOME'=>'Member entry','OTP'=>'Verify code','FORM'=>'Submit member form','SETUP'=>'Account setup',
    'DETAIL'=>'Load first incomplete stage','PLAN'=>'Choose plan','ACT'=>'Confirm Pro','CALL'=>'Book orientation',
    'SKIP'=>'Skip orientation','DONE'=>'Finish onboarding','END'=>'Member calendar'] as $id=>$name) {
    $journey['features'][] = ['id'=>$id,'name'=>$name,'pageId'=>'P'];
}
$journey['deps'] = [dep('LOGIN','HOME','END','Returning member with completed profile'),
    dep('DEP-ENROLL','HOME','OTP','Enroll workshop and request a verification code'), dep('VERIFY','OTP','FORM'),
    dep('CREATE','FORM','SETUP'), dep('ALREADY','SETUP','END','Profile already complete'),
    dep('LOAD','SETUP','DETAIL'), dep('NEXT','DETAIL','PLAN'), dep('PRO','PLAN','ACT'), dep('PROCALL','ACT','CALL'),
    dep('DIRECT-CALL','PLAN','CALL'), dep('OPTIONAL','CALL','SKIP'), dep('SKIPDONE','SKIP','END'),
    dep('BOOK','CALL','DONE'), dep('CALENDAR','DONE','END'), dep('RETRY','DONE','CALL')];
$runJourney = static fn($candidate) => peta_ai_compose($journey, 'flow enroll workshop', static fn() => [
    'intent'=>'flow','candidates'=>[$candidate],'related'=>[],'suggestions'=>[]]);
foreach ([['entry'=>'FORM','goals'=>['SETUP','END']], ['entry'=>'HOME','goals'=>['SETUP','END']],
    ['entry'=>'HOME','goals'=>['END'],'via'=>['DETAIL'],'startEdge'=>'DEP-ENROLL']] as $anchor) {
    $result = $runJourney($anchor);
    eq('ditemukan',$result['status']);
    $flow = $result['candidates'][0];
    eq('HOME',$flow['entry']);
    eq(['END'],$flow['outcomes']);
    eq([],array_values(array_intersect(['LOGIN','ALREADY'],$flow['edges'])));
    foreach (['DEP-ENROLL','VERIFY','CREATE','LOAD','PRO','DIRECT-CALL','OPTIONAL','BOOK','CALENDAR'] as $rel) {
        if (!in_array($rel,$flow['edges'],true)) throw new RuntimeException("Missing journey edge: $rel");
    }
    eq(['END'], $flow['levels'][count($flow['levels']) - 1]);
}
echo "Journey: recover action entry, keep intermediate checkpoints and verified branches without shortcuts\n";

// The first response confuses a dead-end block with a required checkpoint. The server must
// look outward at the saved graph before asking the model to confirm the journey's scope.
$journey['features'][] = ['id'=>'BLOCK','name'=>'Show verification error','pageId'=>'P'];
$journey['deps'][] = dep('DEP-BLOCK','OTP','BLOCK','Verification fails; form submission is blocked');
for ($i=0;$i<60;$i++) $journey['features'][] = ['id'=>'NOISE-'.$i,'name'=>'Enroll workshop archive','pageId'=>'P'];
$stages = [];
$adaptive = peta_ai_compose($journey,'flow enroll workshop',static function ($stage,$context) use (&$stages) {
    $stages[]=$stage;
    $c=['entry'=>'HOME','startEdge'=>'DEP-ENROLL','goals'=>['FORM'],'via'=>['BLOCK']];
    if ($stage==='refine_flow') {
        $ids=array_column($context['dependencies'],'id');
        foreach (['CREATE','LOAD','CALENDAR','DEP-BLOCK'] as $id) eq(true,in_array($id,$ids,true));
        eq(false,str_contains(json_encode($context),'conditionKnown'));
        eq(false,str_contains(json_encode($context),'activeRunId'));
        $c['goals']=['END']; $c['via']=['BLOCK','DETAIL']; $c['milestones']=['FORM'];
        $c['branchKinds']=['DEP-BLOCK'=>'blocked','RETRY'=>'recovery','PRO'=>'choice','LOGIN'=>'blocked'];
    }
    return ['intent'=>'flow','related'=>[],'suggestions'=>[],'candidates'=>[$c]];
});
eq(['interpret','refine_flow'],$stages);
eq('ditemukan',$adaptive['status']);
$flow=$adaptive['candidates'][0];
eq(['END'],$flow['outcomes']); eq(['FORM'],$flow['milestones']);
eq(false,in_array('DEP-BLOCK',$flow['edges'],true));
eq(['DEP-BLOCK'=>'blocked','RETRY'=>'recovery'],$flow['sideBranches']);
$liveFlow=peta_ai_live($adaptive,$journey)['candidates'][0];
eq('Verification fails; form submission is blocked',array_column($liveFlow['branchRelations'],'notes','id')['DEP-BLOCK']['expected']);
echo "Incomplete context expands along real edges; blocked checkpoint stays a separate branch\n";
