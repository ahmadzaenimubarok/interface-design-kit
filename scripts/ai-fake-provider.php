<?php
// Only loaded by the isolated PHP router; never deploy scripts/.
function peta_fixture_dns(string $host): array { return ['1.1.1.1']; }
function peta_fixture_call(array $settings, array $target, string $stage, array $payload): array {
    file_put_contents('__FIXTURE_AI_DIR__/calls.jsonl',json_encode([$stage,$payload], JSON_THROW_ON_ERROR)."\n", FILE_APPEND | LOCK_EX);
    if ($stage === 'test') return ['ok'=>true];
    if (str_contains($payload['query'], 'invalid-json')) return peta_ai_decode('invalid json', $settings['apiKey']);
    if (str_contains($payload['query'], 'timeout-fixture')) throw new PetaAiError(504, 'timeout', 'Provider AI terlalu lama merespons. Coba lagi nanti.');
    if ($payload['query'] === 'flow register salon') {
        $candidate = $stage === 'refine_flow'
            ? ['entry'=>'F-006','startEdge'=>'DEP-6-7','goals'=>['F-009','F-013'], 'via'=>['F-014'],
                'milestones'=>['F-008'], 'branchKinds'=>['DEP-7-14'=>'blocked']]
            : ['entry'=>'F-008','goals'=>['F-009'],'via'=>['F-014']];
        return ['intent'=>'flow','answer'=>null,'candidates'=>[$candidate + ['title'=>'Registrasi salon']],
            'related'=>['F-003'], 'suggestions'=>[['sourceId'=>'F-013','targetId'=>'F-003','reason'=>'Perlu ditinjau.', 'confidence'=>'low']]];
    }
    if ($stage !== 'interpret') throw peta_ai_bad_output();
    if ($payload['query'] === 'xyzabc') return ['intent'=>'feature','answer'=>null,'candidates'=>[],'related'=>[],'suggestions'=>[]];
    $deps = array_column($payload['dependencies'], 'id');
    return [
        'intent'=>'effect',
        'answer'=>['text'=>'{{F-002}} diperbarui setelah {{F-001}}.', 'evidence'=>[in_array('D-1', $deps, true) ? 'D-1' : 'missing']],
        'candidates'=>[
            ['entry'=>'F-001','ids'=>['F-002','F-001','F-003','F-005'], 'title'=>'Pembaruan skor', 'confidence'=>'high', 'reason'=>'{{F-001}} paling dekat dengan pertanyaan.',
                'narrative'=>'{{F-002}} terlihat setelah perubahan.', 'explanations'=>['F-002'=>'{{F-002}} menampilkan nilai terbaru.']],
            ['entry'=>'F-003','ids'=>['F-003','F-001'], 'title'=>'Pencatatan hasil', 'confidence'=>'medium', 'reason'=>'{{F-003}} terkait hasil pertandingan.'],
        ],
        'related'=>[],
        'suggestions'=>[['sourceId'=>'F-002','targetId'=>'F-003','reason'=>'Pertimbangkan sinkronisasi ke {{F-003}}.', 'confidence'=>'medium']],
    ];
}
