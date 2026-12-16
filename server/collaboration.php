<?php
declare(strict_types=1);

function peta_graph_changed(array $before, array $after): bool {
    foreach (['pages','features','deps'] as $key) {
        if (($before[$key] ?? []) !== ($after[$key] ?? [])) return true;
    }
    return false;
}

function peta_presence_cursor(mixed $value): ?array {
    if ($value === null) return null;
    $anchor = $value['anchor'] ?? null;
    if (!is_array($value) || !is_string($anchor) || !preg_match('/^[A-Za-z0-9_-]{1,100}$/D', $anchor)) {
        throw new DomainException('Posisi cursor tidak valid.');
    }
    foreach (['x','y'] as $key) {
        $n = $value[$key] ?? null;
        if ((!is_int($n) && !is_float($n)) || !is_finite((float)$n) || $n < 0 || $n > 1) {
            throw new DomainException('Posisi cursor tidak valid.');
        }
    }
    return ['anchor'=>$anchor,'x'=>$value['x'],'y'=>$value['y']];
}

function peta_presence_update(array $entries, string $id, ?array $cursor, bool $leave, float $now, ?string $featureId = null): array {
    foreach ($entries as $key=>$entry) {
        if (($entry['at'] ?? 0) <= $now - 8) unset($entries[$key]);
    }
    if ($leave) unset($entries[$id]);
    elseif (isset($entries[$id]) || count($entries) < 40) $entries[$id]=['at'=>$now,'cursor'=>$cursor,'featureId'=>$featureId];
    return $entries;
}

function peta_presence_peers(array $entries, string $id): array {
    $peers=[];
    foreach ($entries as $key=>$entry) if ($key !== $id) {
        $peer=['id'=>$key,'cursor'=>$entry['cursor']];
        if (isset($entry['featureId'])) $peer['featureId']=$entry['featureId'];
        $peers[]=$peer;
    }
    return $peers;
}

function peta_presence_exchange(int $project, string $id, ?array $cursor, bool $leave, ?string $featureId = null): array {
    // Service-owned, outside the web root. Use one lock per project, never per cursor.
    $path='/var/lib/peta-testing-sessions/presence/'.$project.'.json';
    $handle=fopen($path,'c+');
    if (!$handle) throw new RuntimeException('Presence storage unavailable');
    try {
        if (!flock($handle,LOCK_EX)) throw new RuntimeException('Presence lock unavailable');
        $raw=stream_get_contents($handle);
        $entries=$raw ? json_decode($raw,true,16,JSON_THROW_ON_ERROR) : [];
        $entries=peta_presence_update($entries,$id,$cursor,$leave,microtime(true),$featureId);
        $encoded=json_encode($entries,JSON_THROW_ON_ERROR);
        rewind($handle);
        if (!ftruncate($handle,0) || fwrite($handle,$encoded)!==strlen($encoded)) throw new RuntimeException('Presence write failed');
        fflush($handle);
        return peta_presence_peers($entries,$id);
    } finally { fclose($handle); }
}
