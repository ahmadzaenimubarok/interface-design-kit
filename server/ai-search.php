<?php
declare(strict_types=1);

const PETA_AI_PROMPT_VERSION = 4;

final class PetaAiError extends RuntimeException {
    public function __construct(public readonly int $status, public readonly string $kind, string $message) {
        parent::__construct($message);
    }
}

function peta_ai_text(mixed $value, int $length = 500): string {
    return is_string($value) ? mb_substr(trim($value), 0, $length, 'UTF-8') : '';
}

function peta_ai_graph(array $state): array {
    $pages = array_column($state['pages'], null, 'id');
    $features = $deps = $neighbors = [];
    foreach ($state['features'] as $feature) {
        if (($feature['archived'] ?? false) === true) continue;
        $id = $feature['id'];
        $page = $pages[$feature['pageId']] ?? [];
        $features[$id] = ['id'=>$id, 'name'=>peta_ai_text($feature['name'] ?? null, 160),
            'page'=>peta_ai_text($page['name'] ?? null, 120), 'route'=>peta_ai_text($page['route'] ?? null, 160),
            'criticality'=>peta_ai_text($feature['criticality'] ?? null, 20)];
    }
    foreach ($state['deps'] as $dep) {
        $from = $dep['sourceId']; $to = $dep['targetId'];
        if (($dep['active'] ?? false) !== true || !isset($features[$from], $features[$to])) continue;
        $deps[$dep['id']] = array_intersect_key($dep, array_flip(['id','sourceId','targetId','type','trigger','condition','expected']));
        $neighbors[$from][$to] = $neighbors[$to][$from] = true;
    }
    $outgoing = [];
    foreach ($deps as $id => $edge) $outgoing[$edge['sourceId']][] = (string)$id;
    return compact('features', 'deps', 'neighbors', 'outgoing');
}

function peta_ai_ids(mixed $raw, array $allowed, int $limit): array {
    if (!is_array($raw) || !array_is_list($raw)) return [];
    $ids = [];
    foreach ($raw as $id) {
        if (is_string($id) && isset($allowed[$id])) $ids[$id] = $id;
        if (count($ids) >= $limit) break;
    }
    return array_values($ids);
}

function peta_ai_expand(array $graph, array $seeds, int $depth = 2, int $nodeLimit = 48, int $edgeLimit = 100): array {
    $queue = array_map(static fn($id) => [$id, 0], peta_ai_ids($seeds, $graph['features'], $nodeLimit));
    $seen = array_fill_keys(array_column($queue, 0), true);
    for ($i = 0; isset($queue[$i]) && count($seen) < $nodeLimit; $i++) {
        [$id, $distance] = $queue[$i];
        if ($distance >= $depth) continue;
        foreach ($graph['neighbors'][$id] ?? [] as $neighbor => $_) {
            if (isset($seen[$neighbor])) continue;
            $seen[$neighbor] = true;
            $queue[] = [(string)$neighbor, $distance + 1];
            if (count($seen) >= $nodeLimit) break;
        }
    }
    $features = $deps = [];
    foreach ($seen as $id => $_) $features[$id] = $graph['features'][$id];
    foreach ($graph['deps'] as $id => $dep) {
        if (!isset($seen[$dep['sourceId']], $seen[$dep['targetId']])) continue;
        $deps[$id] = $dep;
        if (count($deps) >= $edgeLimit) break;
    }
    return compact('features', 'deps');
}

/** Local ranking only chooses context; a lexical miss is not a semantic rejection. */
function peta_ai_context(array $graph, string $query, ?array &$matchScores = null): array {
    $tokens = static function (string $text): array {
        preg_match_all('/[\p{L}\p{N}][\p{L}\p{N}-]*/u', mb_strtolower($text, 'UTF-8'), $matches);
        return array_fill_keys($matches[0], true);
    };
    $terms = $tokens($query);
    $featureTerms = $noteTerms = $freq = [];
    $count = static function (array $keys) use (&$freq): array {
        foreach ($keys as $term => $_) $freq[$term] = ($freq[$term] ?? 0) + 1;
        return $keys;
    };
    foreach ($graph['features'] as $id => $f) {
        $featureTerms[$id] = $count(array_intersect_key($terms, $tokens($f['id'].' '.$f['name'].' '.$f['page'])));
    }
    foreach ($graph['deps'] as $id => $d) {
        $noteTerms[$id] = $count(array_intersect_key($terms, $tokens(implode(' ', peta_ai_notes($d)))));
    }
    $score = static function (array $matches) use ($freq): float {
        $sum = 0;
        foreach ($matches as $term => $_) {
            if (mb_strlen((string)$term, 'UTF-8') >= 3) $sum += 1 / sqrt($freq[$term]);
        }
        return $sum;
    };
    $featureScore = array_map($score, $featureTerms);
    $noteScore = array_map($score, $noteTerms);
    $rank = $featureScore;
    foreach ($graph['deps'] as $id => $d) {
        foreach ([$d['sourceId'], $d['targetId']] as $endpoint) {
            $rank[$endpoint] = max($rank[$endpoint], $featureScore[$endpoint] + $noteScore[$id]);
        }
    }
    uksort($rank, static function ($a, $b) use ($rank, $graph): int {
        return ($rank[$b] <=> $rank[$a]) ?: (count($graph['neighbors'][$b] ?? []) <=> count($graph['neighbors'][$a] ?? []))
            ?: strcmp((string)$a, (string)$b);
    });
    $ranked = array_map('strval', array_keys($rank));
    $seeds = array_slice(array_keys(array_filter($rank, static fn($value) => $value > 0)), 0, 12);
    $seeds = array_map('strval', $seeds ?: array_slice($ranked, 0, 12));
    $nearby = peta_ai_expand($graph, $seeds, 4, 40, 1);
    $features = $dependencies = [];
    // Reserve enough room for evidence, even when the feature labels use multibyte text.
    $bytes = 0;
    $add = static function (array &$list, array $item, int $budget) use (&$bytes): bool {
        $size = strlen(json_encode($item, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)) + 1;
        if (count($list) >= 40 || $bytes + $size > $budget) return false;
        $list[] = $item;
        $bytes += $size;
        return true;
    };
    $selected = [];
    foreach (array_unique([...array_keys($nearby['features']), ...$ranked]) as $id) {
        $f = array_intersect_key($graph['features'][$id], array_flip(['id','name','page']));
        if (!$add($features, $f, 6500)) break;
        $selected[$id] = true;
    }
    $deps = array_filter($graph['deps'], static fn($d) => isset($selected[$d['sourceId']], $selected[$d['targetId']]));
    $position = array_flip(array_keys($selected));
    uksort($deps, static function ($a, $b) use ($deps, $noteScore, $position): int {
        $near = static fn($d) => min($position[$d['sourceId']], $position[$d['targetId']]);
        return ($noteScore[$b] <=> $noteScore[$a]) ?: ($near($deps[$a]) <=> $near($deps[$b]))
            ?: strcmp((string)$a, (string)$b);
    });
    $matchScores = $noteScore;
    foreach ($deps as $d) {
        foreach (['trigger','condition','expected'] as $key) $d[$key] = peta_ai_text($d[$key] ?? null, 140);
        $add($dependencies, $d, 10000);
    }
    return compact('query', 'features', 'dependencies');
}

function peta_ai_walk(array $seeds, array $adjacent): array {
    $queue = $seeds;
    $distance = array_fill_keys($seeds, 0);
    for ($i = 0; isset($queue[$i]); $i++) {
        $id = $queue[$i];
        foreach ($adjacent[$id] ?? [] as $next) {
            if (isset($distance[$next])) continue;
            $distance[$next] = $distance[$id] + 1;
            $queue[] = $next;
        }
    }
    return $distance;
}

function peta_ai_explanation(mixed $text, array $allowed, int $limit): string {
    if (!is_string($text) || mb_strlen($text, 'UTF-8') > $limit) return '';
    $unmarked = preg_replace('/\{\{[A-Za-z0-9_-]{1,100}\}\}/', '', $text);
    if (str_contains($unmarked ?? '', '{{') || str_contains($unmarked ?? '', '}}')) return '';
    $valid = true;
    $out = preg_replace_callback('/\{\{([A-Za-z0-9_-]{1,100})\}\}/', static function ($m) use ($allowed, &$valid) {
        if (!isset($allowed[$m[1]])) { $valid = false; return ''; }
        return $allowed[$m[1]]['name'];
    }, $text);
    return $valid && $out !== null && mb_strlen($out, 'UTF-8') <= $limit ? trim($out) : '';
}

function peta_ai_confidence(mixed $value): string {
    return match ($value) { 'high'=>'tinggi', 'medium'=>'sedang', default=>'rendah' };
}

function peta_ai_notes(array $dep): array {
    return array_filter(array_intersect_key($dep, array_flip(['trigger','condition','expected'])),
        static fn($value) => is_string($value) && preg_match('/\S/u', $value) === 1);
}

function peta_ai_candidate(array $raw, array $ids, array $features, array $deps, array $extra): array {
    $selected = array_fill_keys($ids, true);
    $entry = $raw['entry'] ?? null;
    $entry = is_string($entry) && isset($selected[$entry]) ? $entry : null;
    $forward = $reverse = $eligible = [];
    foreach ($deps as $id => $d) {
        $a = $d['sourceId']; $b = $d['targetId'];
        if (!isset($selected[$a], $selected[$b])) continue;
        $forward[$a][] = $b;
        $reverse[$b][] = $a;
        $eligible[$id] = $d;
    }
    $distance = $entry === null ? [] : peta_ai_walk([$entry], $forward);
    $upstream = peta_ai_walk(array_map('strval', array_keys($distance)), $reverse);
    $levels = $incoming = $related = $edges = $incomingEdges = $returns = $types = $outgoing = [];
    foreach ($ids as $id) {
        if (isset($distance[$id])) $levels[$distance[$id]][] = $id;
        elseif (isset($upstream[$id])) $incoming[] = $id;
        else $related[] = $id;
    }
    // Related choices cannot create steps or imply a missing link.
    foreach ($extra as $id) {
        if (isset($selected[$id])) continue;
        foreach ($deps as $d) {
            if (($d['sourceId'] === $id && isset($upstream[$d['targetId']])) ||
                ($d['targetId'] === $id && isset($upstream[$d['sourceId']]))) continue 2;
        }
        $related[] = $id;
    }
    ksort($levels, SORT_NUMERIC);
    $levels = count($distance) > 1 ? array_values($levels) : [];
    foreach ($eligible as $id => $d) {
        $a = $d['sourceId']; $b = $d['targetId'];
        if ($levels && isset($distance[$a], $distance[$b])) {
            $edges[] = (string)$id;
            $outgoing[$a] = true;
            if ($distance[$b] < $distance[$a] || ($a === $b)) $returns[] = (string)$id;
            $types[$d['type']] = true;
        } elseif (!isset($distance[$a]) && isset($upstream[$a], $upstream[$b])) {
            $incomingEdges[] = (string)$id;
        }
    }
    $outcomes = array_values(array_filter(array_merge(...$levels), static fn($id) => !isset($outgoing[$id])));
    $allowed = array_intersect_key($features, array_fill_keys([...$ids, ...$related], true));
    $explanations = [];
    foreach (is_array($raw['explanations'] ?? null) ? $raw['explanations'] : [] as $id => $value) {
        if (isset($allowed[$id]) && ($text = peta_ai_explanation($value, $allowed, 240)) !== '') $explanations[$id] = $text;
    }
    $title = peta_ai_explanation($raw['title'] ?? null, $allowed, 90);
    $reason = peta_ai_explanation($raw['reason'] ?? null, $allowed, 280);
    $narrative = peta_ai_explanation($raw['narrative'] ?? null, $allowed, 440);
    $confidence = peta_ai_confidence($raw['confidence'] ?? null);
    $types = array_keys($types);
    return compact('title','reason','narrative','confidence','entry','levels','incoming','related','edges','incomingEdges','returns','outcomes','types','explanations');
}

/** Follow only real, active, outward edges. Partially explored graphs must not be called complete. */
function peta_ai_trace(array $graph, string $entry, array $goals, array $blocked = [], int $nodeLimit = 64,
    int $edgeLimit = 512, bool $avoidDirect = false): array {
    $queue = [$entry];
    $seen = [$entry=>true];
    $stops = array_fill_keys($goals, true);
    $reverse = $edges = [];
    $bounded = false;
    $inspected = 0;
    for ($i = 0; isset($queue[$i]); $i++) {
        $from = $queue[$i];
        if (isset($stops[$from])) continue;
        foreach ($graph['outgoing'][$from] ?? [] as $id) {
            if ($inspected >= $edgeLimit) { $bounded = true; break 2; }
            $inspected++;
            $d = $graph['deps'][$id];
            $to = $d['targetId'];
            if (isset($blocked[$to]) || ($avoidDirect && $from === $entry && isset($stops[$to]))) continue;
            if (!isset($seen[$to])) {
                if (count($queue) >= $nodeLimit) { $bounded = true; continue; }
                $seen[$to] = true;
                $queue[] = $to;
            }
            $reverse[$to][] = $from;
            $edges[$id] = $d;
        }
    }
    $reached = array_values(array_filter($goals, static fn($id) => $id !== $entry && isset($seen[$id])));
    $missingGoals = array_values(array_diff($goals, $reached));
    // If any goal is reachable, show its connecting branches only, not unrelated downstream detours.
    if ($reached) {
        $corridor = peta_ai_walk($reached, $reverse);
        $edges = array_filter($edges, static fn($d) => isset($corridor[$d['sourceId']], $corridor[$d['targetId']]));
        $queue = array_values(array_filter($queue, static fn($id) => isset($corridor[$id])));
    }
    return [$queue, $edges, $reached, $missingGoals, $bounded, $inspected];
}

/** Recover a preceding action only if the visible notes uniquely favor one connected edge. */
function peta_ai_start_edge(array $candidate, array $graph, array $sub, string $entry): ?array {
    $best = []; $score = 0.0;
    foreach ($sub['deps'] as $id => $edge) {
        $explicit = ($candidate['startEdge'] ?? null) === (string)$id;
        $match = $sub['matchScores'][$id] ?? 0;
        if (!$explicit && ($match <= 0 || $match < $score)) continue;
        if ($edge['targetId'] !== $entry && $edge['sourceId'] !== $entry) {
            [, , $reached, , $bounded] = peta_ai_trace($graph, $edge['targetId'], [$entry], [$edge['sourceId']=>true], 16, 48);
            if (!$reached || ($bounded && !$explicit)) continue;
        }
        if ($explicit) return $edge;
        if ($match > $score) { $score = $match; $best = []; }
        $best[] = $edge;
    }
    return count($best) === 1 ? $best[0] : null;
}

function peta_ai_journey(array $graph, string $entry, array $goals, array $via, ?array $start): array {
    $seen = [$entry=>true]; $deps = []; $reached = []; $bounded = false;
    $from = $entry; $budget = 512; $implicit = false;
    if ($start !== null && $start['sourceId'] !== $start['targetId']) {
        $from = $start['targetId'];
        $seen = [$start['sourceId']=>true, $from=>true];
        $deps[$start['id']] = $start;
        --$budget;
        if ($entry !== $start['sourceId'] && $entry !== $from) array_unshift($via, $entry);
    }
    // Two reachable ordered anchors may be a checkpoint and its later destination, not competing termini.
    if (count($goals) === 2) {
        [$first, $last] = $goals;
        [, , $toFirst, , , $a] = peta_ai_trace($graph, $from, [$first,$last], array_diff_key($seen, [$from=>true]), 40, min(80,$budget));
        $budget -= $a;
        if (in_array($first,$toFirst,true) || $from === $first) {
            [, , $continues, , , $b] = peta_ai_trace($graph, $first, [$last], array_diff_key($seen,[$first=>true]), 40, min(80,$budget), true);
            $budget -= $b;
            if ($continues) {
                if (!in_array($first, $via, true) && $from !== $first) $via[] = $first;
                $goals = [$last];
                $implicit = true;
            }
        }
    }
    $via = array_values(array_diff(array_unique($via), [$from], $goals));
    if ($via && $goals) {
        // A checkpoint is not mandatory if it cannot lead to any requested destination.
        $reverse = [];
        foreach ($graph['deps'] as $d) {
            if (!isset($seen[$d['targetId']]) || $d['targetId'] === $from) $reverse[$d['targetId']][] = $d['sourceId'];
        }
        $canFinish = peta_ai_walk($goals,$reverse);
        $via = array_values(array_filter($via,static fn($id) => isset($canFinish[$id])));
    }
    if (!$goals) return [array_map('strval',array_keys($seen)), $deps, [], [], false];
    $legs = [...array_map(static fn($id) => [$id], $via), $goals];
    foreach ($legs as $i => $targets) {
        $final = $i === count($legs) - 1;
        [$nodes,$edges,$hit,,$trimmed,$cost] = peta_ai_trace($graph,$from,$targets,array_diff_key($seen,[$from=>true]),
            65-count($seen),$budget,$final && $implicit);
        $budget -= $cost;
        $bounded = $bounded || $trimmed;
        $seen += array_fill_keys($nodes,true);
        $deps += $edges;
        if ($final) $reached = $hit;
        if (!$hit || $trimmed || $final) break;
        $from = $hit[0];
    }
    return [array_map('strval',array_keys($seen)), $deps, $reached, array_values(array_diff($goals,$reached)), $bounded];
}

/** On a flow, layer the longest forward progression; a shortcut cannot put the outcome before a branch. */
function peta_ai_flow_levels(string $entry, array $deps): array {
    $adj = $marks = $returns = $order = [];
    foreach ($deps as $id => $d) $adj[$d['sourceId']][$id] = $d['targetId'];
    $visit = static function ($id) use (&$visit, &$marks, &$order, &$returns, $adj): void {
        $marks[$id] = 1;
        foreach ($adj[$id] ?? [] as $edge => $to) {
            if (($marks[$to] ?? 0) === 1) $returns[$edge] = true;
            elseif (!isset($marks[$to])) $visit($to);
        }
        $marks[$id] = 2;
        $order[] = $id;
    };
    $visit($entry);
    $distance = [$entry=>0]; $levels = [];
    foreach (array_reverse($order) as $id) {
        foreach ($adj[$id] ?? [] as $edge => $to) {
            if (!isset($returns[$edge])) $distance[$to] = max($distance[$to] ?? 0, $distance[$id]+1);
        }
    }
    foreach (peta_ai_walk([$entry],array_map('array_values',$adj)) as $id => $_) $levels[$distance[$id]][] = (string)$id;
    ksort($levels,SORT_NUMERIC);
    return [count($distance)>1 ? array_values($levels) : [], array_map('strval',array_keys($returns))];
}

/** Only graph-grounded IDs and bounded model text survive; live data is attached separately. */
function peta_ai_validate(array $raw, array $sub, array $state): array {
    $graph = peta_ai_graph($state);
    $features = $sub['features'];
    $candidates = $chosen = $evidenceAllowed = $suggestions = [];
    $related = peta_ai_ids($raw['related'] ?? null, $features, 12);
    $intent = $raw['intent'] ?? 'effect';
    $routes = [];
    foreach (is_array($raw['candidates'] ?? null) ? $raw['candidates'] : [] as $candidate) {
        if (!is_array($candidate)) continue;
        $ids = peta_ai_ids($candidate['ids'] ?? null, $features, 24);
        $entry = peta_ai_ids([$candidate['entry'] ?? null], $features, 1)[0] ?? null;
        $deps = $sub['deps'];
        $candidateFeatures = $features;
        $extra = $related;
        $missingGoals = [];
        $bounded = false;
        $complete = false;
        if ($intent === 'flow') {
            $goals = array_values(array_diff(peta_ai_ids($candidate['goals'] ?? null, $features, 6), [$entry]));
            if ($entry === null) continue;
            $sortedGoals = $goals;
            sort($sortedGoals, SORT_STRING);
            $routeKey = json_encode([$entry, $sortedGoals]);
            if (isset($routes[$routeKey])) continue;
            $routes[$routeKey] = true;
            $via = peta_ai_ids($candidate['via'] ?? null, $features, 3);
            $start = $goals ? peta_ai_start_edge($candidate,$graph,$sub,$entry) : null;
            [$ids, $deps, $reached, $missingGoals, $bounded] = peta_ai_journey($graph,$entry,$goals,$via,$start);
            if ($start !== null) $candidate['entry'] = $start['sourceId'];
            $candidateFeatures = $graph['features'];
            $extra = array_values(array_unique([...$missingGoals, ...$related]));
        }
        if (!$ids) continue;
        $set = array_fill_keys($ids, true);
        $c = peta_ai_candidate($candidate, $ids, $candidateFeatures, $deps, $extra);
        if ($intent === 'flow') {
            [$c['levels'], $c['returns']] = peta_ai_flow_levels($c['entry'], $deps);
            $c['outcomes'] = $reached;
            $complete = (bool)$reached && !$missingGoals && !$bounded;
        }
        $milestones = $sideBranches = $edgeKinds = [];
        if ($intent === 'flow') {
            $milestones = peta_ai_ids($candidate['milestones'] ?? [], $set, 6);
            $milestones = array_values(array_diff($milestones, [$c['entry']], $c['outcomes']));
            $labels = is_array($candidate['branchKinds'] ?? null) ? $candidate['branchKinds'] : [];
            $kind = static function ($id) use ($labels,$sub): ?string {
                $value = isset($sub['deps'][$id]) ? ($labels[$id] ?? null) : null;
                return in_array($value,['blocked','recovery','choice'],true) ? $value : null;
            };
            foreach ($c['edges'] as $id) {
                if (in_array($id,$c['returns'],true)) $sideBranches[$id] = $kind($id) ?? 'recovery';
                elseif (($label = $kind($id)) !== null) $edgeKinds[$id] = $label;
            }
            foreach (array_merge(...$c['levels']) as $id) {
                if ($id === $c['entry'] || in_array($id,$c['outcomes'],true)) continue;
                foreach ($graph['outgoing'][$id] ?? [] as $edge) {
                    if (count($sideBranches) >= 16) break 2;
                    if (isset($set[$graph['deps'][$edge]['targetId']])) continue;
                    $sideBranches[$edge] = $kind($edge) ?? 'other';
                }
            }
        }
        if ($sideBranches) {
            $positions = array_flip(array_merge(...$c['levels']));
            uksort($sideBranches,static fn($a,$b) => ($positions[$graph['deps'][$a]['sourceId']] ?? PHP_INT_MAX)
                <=> ($positions[$graph['deps'][$b]['sourceId']] ?? PHP_INT_MAX));
        }
        $candidates[] = $c + compact('complete','missingGoals','bounded','milestones','sideBranches','edgeKinds');
        $chosen += array_fill_keys([...$ids, ...$c['related']], true);
        foreach ($sub['deps'] as $id => $d) {
            if (isset($set[$d['sourceId']], $set[$d['targetId']]) && peta_ai_notes($d)) $evidenceAllowed[$id] = true;
        }
        if (count($candidates) === 3) break;
    }
    $related = $candidates ? [] : $related;
    $chosen += array_fill_keys($related, true);
    $allowed = array_intersect_key($graph['features'], $chosen);
    $pairs = [];
    foreach ($state['deps'] as $d) $pairs[$d['sourceId'] . '>' . $d['targetId']] = true;
    foreach (is_array($raw['suggestions'] ?? null) ? $raw['suggestions'] : [] as $s) {
        if (!is_array($s)) continue;
        $sourceId = $s['sourceId'] ?? null; $targetId = $s['targetId'] ?? null;
        if (!is_string($sourceId) || !is_string($targetId) || $sourceId === $targetId || !isset($allowed[$sourceId], $allowed[$targetId])) continue;
        $pair = "$sourceId>$targetId";
        if (isset($pairs[$pair])) continue;
        $reason = peta_ai_explanation($s['reason'] ?? null, $allowed, 280);
        if ($reason === '') continue;
        $confidence = peta_ai_confidence($s['confidence'] ?? null);
        $pairs[$pair] = true;
        $suggestions[] = compact('sourceId', 'targetId', 'reason', 'confidence');
        if (count($suggestions) === 6) break;
    }
    $answer = null;
    $evidence = is_array($raw['answer'] ?? null) ? ($raw['answer']['evidence'] ?? null) : null;
    $rawText = is_array($raw['answer'] ?? null) ? ($raw['answer']['text'] ?? null) : null;
    // Be conservative about multiple sentences. Check before substituting names (which may contain periods).
    $singleSentence = is_string($rawText) && preg_match('/[\r\n]|[.!?]\s+(?=\S)|[。！？](?=\S)/u', trim($rawText)) === 0;
    $text = $singleSentence ? peta_ai_explanation($rawText, $allowed, 340) : '';
    if ($text !== '' && is_array($evidence) && array_is_list($evidence) && count($evidence) <= 6 && $evidence) {
        $valid = peta_ai_ids($evidence, $evidenceAllowed, 6);
        if (count($valid) === count($evidence)) $answer = ['text'=>$text, 'evidence'=>$valid];
    }
    if ($intent === 'flow') $answer = null;
    $status = ($answer || ($intent === 'flow' && count($candidates) === 1 && $candidates[0]['complete']))
        ? 'ditemukan' : ($chosen ? 'sebagian' : 'tidak_ditemukan');
    return compact('intent','status','answer','candidates','related','suggestions');
}

function peta_ai_bad_output(): PetaAiError {
    return new PetaAiError(502, 'invalid_output', 'AI tidak mengembalikan hasil yang valid. Coba jalankan ulang.');
}

/** Build a second, directed context from the saved graph, not from the previous provider payload. */
function peta_ai_followup(array $graph, array $sub, array $initial, array $raw, string $query): ?array {
    if (count($initial['candidates']) !== 1 || count($raw['candidates']) !== 1) return null;
    $first = $initial['candidates'][0];
    $candidate = $raw['candidates'][0];
    $entry = $first['entry'];
    if ($entry === null) return null;
    $start = peta_ai_start_edge($candidate,$graph,$sub,$candidate['entry']);
    $from = $start['targetId'] ?? $entry;
    [$ids,$edges,,, $bounded] = peta_ai_trace($graph,$from,[],$start ? [$entry=>true] : [],36,96);
    if ($start) $edges = [$start['id']=>$start] + $edges;
    $new = array_diff_key($edges,$sub['deps']);
    $invalidVia = array_diff(peta_ai_ids($candidate['via'] ?? [],$sub['features'],3),array_merge(...$first['levels']),[$entry]);
    if (!$new && !$invalidVia && !$first['missingGoals']) return null;
    $features = $dependencies = []; $seen = []; $bytes = 0;
    foreach (array_unique([$entry,...$ids]) as $id) {
        $f = array_intersect_key($graph['features'][$id],array_flip(['id','name','page']));
        $size = strlen(json_encode($f,JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
        if ($bytes + $size > 5000) { $bounded = true; break; }
        $features[] = $f; $seen[$id] = true; $bytes += $size;
    }
    foreach ($edges as $d) {
        if (!isset($seen[$d['sourceId']],$seen[$d['targetId']])) { $bounded = true; continue; }
        foreach (['trigger','condition','expected'] as $key) $d[$key] = peta_ai_text($d[$key] ?? null,180);
        $size = strlen(json_encode($d,JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
        if ($bytes+$size > 15000 || count($dependencies) >= 48) { $bounded = true; break; }
        $dependencies[] = $d; $bytes += $size;
    }
    $proposal = ['entry'=>$entry, 'startEdge'=>$start['id'] ?? null,
        'goals'=>peta_ai_ids($candidate['goals'] ?? [],$sub['features'],6),
        'via'=>peta_ai_ids($candidate['via'] ?? [],$sub['features'],3)];
    $incoming = $visibleOutgoing = [];
    foreach ($dependencies as $d) {
        $incoming[$d['targetId']][$d['sourceId']] = true;
        $visibleOutgoing[$d['sourceId']][$d['id']] = true;
    }
    // Expose the structural endpoints without interpreting a dead end as a successful outcome.
    $endpoints = [];
    foreach ($features as ['id'=>$id]) {
        if ($id === $entry || !isset($incoming[$id])) continue;
        $outside = 0;
        foreach ($graph['outgoing'][$id] ?? [] as $edge) {
            if (!isset($visibleOutgoing[$id][$edge]) && $graph['deps'][$edge]['targetId'] !== $entry) $outside++;
        }
        if (isset($visibleOutgoing[$id]) && !$outside) continue;
        $endpoints[] = ['id'=>$id,'incomingSources'=>count($incoming[$id]),'unshownOutgoing'=>$outside];
    }
    usort($endpoints,static fn($a,$b) => ($a['unshownOutgoing'] <=> $b['unshownOutgoing'])
        ?: ($b['incomingSources'] <=> $a['incomingSources']));
    $endpoints = array_slice($endpoints,0,10);
    return compact('query','features','dependencies','proposal','bounded','endpoints');
}

/** The provider receives only explicitly projected fields and is never given application tools. */
function peta_ai_compose(array $state, string $query, callable $call): array {
    $graph = peta_ai_graph($state);
    $nothing = static fn() => peta_ai_validate([], ['features'=>[], 'deps'=>[]], $state);
    if (!$graph['features']) return $nothing();
    if (count($graph['features']) > 800) throw new PetaAiError(422, 'map_too_large', 'Peta melebihi batas pencarian AI (800 fitur aktif).');
    $context = peta_ai_context($graph, $query, $matchScores);
    $raw = $call('interpret', $context);
    if (!in_array($raw['intent'] ?? null, ['flow','effect','feature'], true)) throw peta_ai_bad_output();
    foreach (['candidates','related','suggestions'] as $field) {
        if (!is_array($raw[$field] ?? null) || !array_is_list($raw[$field])) throw peta_ai_bad_output();
    }
    $sub = ['features'=>array_intersect_key($graph['features'], array_column($context['features'], null, 'id')),
        'deps'=>array_intersect_key($graph['deps'], array_column($context['dependencies'], null, 'id')), 'matchScores'=>$matchScores];
    $initial = peta_ai_validate($raw,$sub,$state);
    if ($raw['intent'] !== 'flow' || !($followup = peta_ai_followup($graph,$sub,$initial,$raw,$query))) return $initial;
    $refined = $call('refine_flow',$followup);
    if (($refined['intent'] ?? null) !== 'flow' || !is_array($refined['candidates'] ?? null)
        || !array_is_list($refined['candidates']) || !$refined['candidates']) return $initial;
    $extra = ['features'=>array_intersect_key($graph['features'],array_column($followup['features'],null,'id')),
        'deps'=>array_intersect_key($graph['deps'],array_column($followup['dependencies'],null,'id')),'matchScores'=>$matchScores];
    $extra['features'] += $sub['features'];
    $extra['deps'] += $sub['deps'];
    $refined['related'] = $raw['related']; $refined['suggestions'] = $raw['suggestions'];
    $result = peta_ai_validate($refined,$extra,$state);
    return $result['candidates'] && ($result['status'] === 'ditemukan' || $initial['status'] !== 'ditemukan') ? $result : $initial;
}

function peta_ai_live_details(array $ids, array $edges, array $state, array $graph, array $latest, array $deps): array {
    $testStatuses = $uncertainDependencies = $regression = [];
    $gaps = ['untested'=>[], 'unverified'=>[], 'isolated'=>[], 'noDependency'=>[]];
    $set = array_fill_keys($ids, true);
    foreach ($ids as $id) {
        $testStatuses[$id] = $status = $latest[$id] ?? 'Belum diuji';
        if ($status === 'Belum diuji') $gaps['untested'][] = $id;
        if ($status !== 'Lulus') $gaps['unverified'][] = $id;
        $neighbors = $graph['neighbors'][$id] ?? [];
        if (!array_intersect_key($neighbors, $set)) $gaps['isolated'][] = $id;
        if (!$neighbors) $gaps['noDependency'][] = $id;
    }
    foreach ($edges as $id) if (($deps[$id]['conditionKnown'] ?? null) === false) $uncertainDependencies[] = $id;
    foreach ($state['impacts'] as $i) {
        if ($i['runId'] !== $state['activeRunId'] || !isset($graph['features'][$i['sourceFeatureId']], $graph['features'][$i['targetFeatureId']]) ||
            (!isset($set[$i['sourceFeatureId']]) && !isset($set[$i['targetFeatureId']]))) continue;
        $regression[] = array_intersect_key($i, array_flip(['id','sourceFeatureId','targetFeatureId','status','priority','distance','conditionUnknown']));
    }
    return compact('testStatuses', 'uncertainDependencies', 'gaps', 'regression');
}

function peta_ai_live(array $cached, array $state): array {
    $graph = peta_ai_graph($state);
    $deps = array_column($state['deps'], null, 'id');
    $latest = [];
    foreach ($state['results'] as $r) {
        if ($r['runId'] === $state['activeRunId'] && in_array($r['status'] ?? null, ['Lulus','Gagal','Terblokir','Perlu konfirmasi'], true)) {
            $latest[$r['featureId']] = $r['status'];
        }
    }
    if ($cached['answer']) {
        $cached['answer']['evidence'] = array_map(static fn($id) => [
            'id'=>$id, 'sourceId'=>$deps[$id]['sourceId'], 'targetId'=>$deps[$id]['targetId'],
            'type'=>$deps[$id]['type'], 'notes'=>peta_ai_notes($deps[$id]),
        ], $cached['answer']['evidence']);
    }
    foreach ($cached['candidates'] as &$c) {
        $ids = array_values(array_unique([
            ...($c['entry'] !== null ? [$c['entry']] : []), ...array_merge(...$c['levels']), ...$c['incoming'], ...$c['related'],
        ]));
        $edges = [...$c['edges'], ...$c['incomingEdges']];
        $c += peta_ai_live_details($ids, $edges, $state, $graph, $latest, $deps);
        $c['relations'] = array_map(static fn($id) => array_intersect_key($deps[$id], array_flip(['id','sourceId','targetId','type']))
            + ['notes'=>peta_ai_notes($deps[$id]) ?: (object)[]], $edges);
        // Summary is structured from actual steps only, never model narrative.
        $c['branchRelations'] = [];
        foreach ($c['sideBranches'] as $id => $kind) {
            $d = $deps[$id];
            $c['branchRelations'][] = array_intersect_key($d,array_flip(['id','sourceId','targetId','type']))
                + ['notes'=>peta_ai_notes($d) ?: (object)[], 'kind'=>$kind];
        }
        $c['summary'] = ['entry' =>$c['entry'] !== null ? $graph['features'][$c['entry']]['name'] : null,
            'steps'=>count(array_merge(...$c['levels'])),
            'outcomes'=>array_map(static fn($id) => $graph['features'][$id]['name'], $c['outcomes']), 'types'=>$c['types']];
        $c['summary']['text'] = match (true) {
            $c['bounded'] => 'Batas penelusuran tercapai. Hanya bagian yang sudah terverifikasi yang ditampilkan.',
            (bool)$c['missingGoals'] => 'Tidak ditemukan jalur searah ke semua tujuan. Hanya relasi yang tercatat yang ditampilkan.',
            $cached['intent'] === 'flow' && !$c['complete'] => 'Titik tujuan belum bisa ditentukan dari data peta.',
            $c['entry'] === null => 'Entry tidak valid. Tidak ada urutan langkah yang dapat ditampilkan.',
            !$c['levels'] => 'Tidak ada langkah lanjutan searah dari titik awal.',
            default => 'Dari ' . $c['summary']['entry'] . ', ada ' . $c['summary']['steps'] . ' langkah pada relasi ' . implode(', ', $c['types']) . '.',
        };
    }
    unset($c);
    $cached['relatedDetails'] = peta_ai_live_details($cached['related'], [], $state, $graph, $latest, $deps);
    return $cached;
}
