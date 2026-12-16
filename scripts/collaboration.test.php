<?php
declare(strict_types=1);
require __DIR__.'/../server/collaboration.php';

function check(bool $value): void { if (!$value) throw new RuntimeException('Collaboration assertion failed'); }
$a=str_repeat('a',32); $b=str_repeat('b',32);
$point=['anchor'=>'F-001','x'=>0.2,'y'=>0.7];
check(peta_presence_cursor($point)===$point);
foreach ([['anchor'=>'../bad','x'=>0,'y'=>0],['anchor'=>'F-001','x'=>-1,'y'=>0],['anchor'=>'F-001','x'=>'0','y'=>0],['anchor'=>'F-001','x'=>0]] as $bad) {
    try { peta_presence_cursor($bad); } catch (DomainException) { continue; }
    throw new RuntimeException('Accepted invalid coordinates');
}
$entries=peta_presence_update([], $a, $point, false, 1.0);
$entries=peta_presence_update($entries, $b, null, false, 2.0);
check(peta_presence_peers($entries,$a)===[['id'=>$b,'cursor'=>null]]);
check(peta_presence_peers($entries,$b)===[['id'=>$a,'cursor'=>$point]]);
$entries=peta_presence_update($entries,$a,null,false,2.5,'F-042');
check(peta_presence_peers($entries,$b)===[['id'=>$a,'cursor'=>null,'featureId'=>'F-042']]);
$entries=peta_presence_update($entries,$a,null,false,2.6);
check(peta_presence_peers($entries,$b)===[['id'=>$a,'cursor'=>null]]);
$entries=peta_presence_update($entries, $b, null, true, 3.0);
check(!isset($entries[$b]));
check(peta_presence_update($entries, $b, null, true, 60.0)===[]);
check(peta_graph_changed(['pages'=>[],'features'=>[],'deps'=>[],'results'=>[1]],['pages'=>[],'features'=>[],'deps'=>[],'results'=>[2]])===false);
check(peta_graph_changed(['pages'=>[],'features'=>[],'deps'=>[]],['pages'=>[1],'features'=>[],'deps'=>[]]));
echo "Presence validation, isolation by tab, leave, expiry and graph version passed.\n";
