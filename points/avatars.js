(function () {
    'use strict';
    var colors = ['#8bcdb0','#b3a3eb','#ffb4ad','#f5d475','#91cbea','#dfa3d8','#a6d57c','#ffbb7e'];
    var labels = ['薄荷芽芽','星星軟糖','桃桃小獸','布丁夥伴','雲朵泡泡','莓果毛球','森林豆豆','橘子圓圓','棉花跳跳兔','蜂蜜抱抱熊','奶茶喵喵','日落小狐狸','月光貓頭鷹','荷葉呱呱','竹林小熊貓','銀河機器人','翡翠小飛龍','奶油汪汪','冰糖小企鵝','泡泡小章魚','海風小鯨魚','陽光小獅子','慢慢小烏龜','彩虹獨角獸'];
    function original(n) {
        var ears=n%3===0?'<path d="M25 40 Q12 2 38 25 M62 25 Q88 2 75 40" fill="'+colors[n]+'"/>':n%3===1?'<path d="M24 34 L13 10 L43 25 M60 25 L88 10 L76 34" fill="'+colors[n]+'"/>':'<path d="M28 31 Q24 4 47 23 M54 23 Q78 4 72 31" fill="'+colors[n]+'"/>';
        return ears+'<ellipse cx="50" cy="86" rx="30" ry="5" fill="#edf0fa"/><path d="M19 54 Q17 21 50 22 Q83 21 81 54 L84 70 Q84 85 69 84 L61 78 L39 78 L31 84 Q16 85 16 70 Z" fill="'+colors[n]+'"/><ellipse cx="50" cy="64" rx="21" ry="18" fill="#ffffff55"/><circle cx="36" cy="48" r="4" fill="#33425b"/><circle cx="64" cy="48" r="4" fill="#33425b"/><circle cx="35" cy="47" r="1" fill="white"/><circle cx="63" cy="47" r="1" fill="white"/><ellipse cx="26" cy="58" rx="6" ry="4" fill="#f38ea566"/><ellipse cx="74" cy="58" rx="6" ry="4" fill="#f38ea566"/><path d="M43 59 Q50 67 57 59" fill="none" stroke="#33425b" stroke-width="2.5" stroke-linecap="round"/>'+ (n%2?'<path d="M49 27 L52 33 L59 34 L54 39 L55 46 L49 42 L43 46 L44 39 L39 34 L46 33 Z" fill="#fff6b8"/>':'<path d="M45 26 Q40 12 51 14 Q63 15 54 27" fill="#ffffff88"/>');
    }
    var shadow = '<ellipse cx="50" cy="89" rx="31" ry="4" fill="#e8edf8"/>';
    function face(x,y,spacing) {
        return '<g fill="#33425b"><circle cx="'+(x-spacing)+'" cy="'+y+'" r="3.5"/><circle cx="'+(x+spacing)+'" cy="'+y+'" r="3.5"/></g><g fill="white"><circle cx="'+(x-spacing-1)+'" cy="'+(y-1)+'" r="1"/><circle cx="'+(x+spacing-1)+'" cy="'+(y-1)+'" r="1"/></g><path d="M'+(x-6)+' '+(y+10)+' Q'+x+' '+(y+16)+' '+(x+6)+' '+(y+10)+'" fill="none" stroke="#33425b" stroke-width="2.4" stroke-linecap="round"/><g fill="#f4a4b4" opacity=".65"><ellipse cx="'+(x-spacing-7)+'" cy="'+(y+7)+'" rx="5" ry="3"/><ellipse cx="'+(x+spacing+7)+'" cy="'+(y+7)+'" rx="5" ry="3"/></g>';
    }
    var bodies = [
        // Rabbit: upright long ears and rounded body.
        '<g fill="#f8dfe9"><ellipse cx="36" cy="23" rx="9" ry="20" transform="rotate(-9 36 23)"/><ellipse cx="64" cy="23" rx="9" ry="20" transform="rotate(9 64 23)"/><ellipse cx="50" cy="66" rx="27" ry="23"/><ellipse cx="50" cy="48" rx="30" ry="24"/></g><g fill="#eea8c6"><ellipse cx="36" cy="20" rx="4" ry="13"/><ellipse cx="64" cy="20" rx="4" ry="13"/></g><ellipse cx="50" cy="73" rx="15" ry="12" fill="white"/><g fill="#f8dfe9"><ellipse cx="31" cy="84" rx="10" ry="5"/><ellipse cx="69" cy="84" rx="10" ry="5"/></g>'+face(50,47,12),
        // Bear: round ears, honey muzzle, little paws.
        '<g fill="#c89265"><circle cx="26" cy="27" r="12"/><circle cx="74" cy="27" r="12"/><ellipse cx="50" cy="66" rx="28" ry="22"/><circle cx="50" cy="48" r="31"/></g><g fill="#eed4ae"><circle cx="26" cy="27" r="6"/><circle cx="74" cy="27" r="6"/><ellipse cx="50" cy="61" rx="17" ry="13"/><ellipse cx="50" cy="78" rx="16" ry="8"/></g><path d="M45 56 Q50 52 55 56 L50 61Z" fill="#715440"/>'+face(50,45,13),
        // Cat: triangular ears, whiskers, curled tail.
        '<path d="M74 74 Q98 73 86 54" fill="none" stroke="#d8b891" stroke-width="10" stroke-linecap="round"/><path d="M22 43 L21 13 L42 28 L60 28 L79 13 L78 45 Q88 75 70 84 L30 84 Q12 76 22 43Z" fill="#e5c7a1"/><path d="M26 31 L26 21 L36 30 M65 30 L74 21 L74 33" fill="#e9a8a9"/><path d="M43 30 L46 41 M50 28 L50 40 M57 30 L54 41" stroke="#bb936a" stroke-width="3" stroke-linecap="round"/><ellipse cx="50" cy="73" rx="17" ry="12" fill="#fff3df"/><path d="M14 55 L28 58 M15 63 L28 62 M72 58 L86 55 M72 62 L85 63" stroke="#a78260" stroke-width="2"/>'+face(50,49,12),
        // Fox: pointed ears and white cheek wedges.
        '<path d="M70 82 Q97 75 89 52 Q87 69 67 69Z" fill="#eaa065"/><path d="M85 67 Q93 60 89 52 Q85 64 79 67Z" fill="#fff4de"/><path d="M21 41 L19 9 L43 26 L57 26 L81 9 L79 41 Q83 66 50 83 Q17 66 21 41Z" fill="#f0a56e"/><path d="M25 31 L24 19 L36 29 M65 29 L76 19 L75 31" fill="#785451"/><path d="M23 49 Q39 49 50 66 Q61 49 77 49 Q71 72 50 78 Q29 72 23 49Z" fill="#fff6e6"/>'+face(50,45,14)+'<path d="M46 61 L54 61 L50 66Z" fill="#5b4a4b"/>',
        // Owl: ear tufts, two large eye discs and feathered wings.
        '<path d="M21 36 L24 15 L39 27 Q50 20 61 27 L76 15 L79 36 Q94 85 50 88 Q6 85 21 36Z" fill="#a5a3d6"/><path d="M23 47 Q9 63 25 78 M77 47 Q91 63 75 78" fill="#7b7cb9"/><g fill="#faf2e8"><circle cx="35" cy="47" r="17"/><circle cx="65" cy="47" r="17"/><ellipse cx="50" cy="74" rx="20" ry="11"/></g><g fill="#33425b"><circle cx="35" cy="47" r="5"/><circle cx="65" cy="47" r="5"/></g><g fill="white"><circle cx="33" cy="45" r="2"/><circle cx="63" cy="45" r="2"/></g><path d="M44 57 L56 57 L50 65Z" fill="#e8b953"/><path d="M40 73 L43 77 M49 73 L52 77 M58 73 L61 77" stroke="#c2b8bd" stroke-width="2"/>',
        // Frog: bulging eye bumps and wide smile.
        '<g fill="#95cca1"><ellipse cx="50" cy="68" rx="26" ry="19"/><ellipse cx="26" cy="84" rx="16" ry="5"/><ellipse cx="74" cy="84" rx="16" ry="5"/><circle cx="30" cy="30" r="15"/><circle cx="70" cy="30" r="15"/><ellipse cx="50" cy="49" rx="37" ry="25"/></g><g fill="#faffef"><circle cx="30" cy="29" r="9"/><circle cx="70" cy="29" r="9"/><ellipse cx="50" cy="72" rx="17" ry="12"/></g><g fill="#33425b"><circle cx="30" cy="29" r="4"/><circle cx="70" cy="29" r="4"/></g><path d="M30 52 Q50 73 70 52" fill="none" stroke="#48705a" stroke-width="3" stroke-linecap="round"/><g fill="#f4a4b4"><ellipse cx="24" cy="48" rx="6" ry="3"/><ellipse cx="76" cy="48" rx="6" ry="3"/></g>',
        // Panda: black ears and tilted eye patches.
        '<g fill="#566278"><circle cx="25" cy="26" r="12"/><circle cx="75" cy="26" r="12"/><ellipse cx="28" cy="74" rx="10" ry="14"/><ellipse cx="72" cy="74" rx="10" ry="14"/></g><ellipse cx="50" cy="69" rx="25" ry="20" fill="#eef1ed"/><circle cx="50" cy="47" r="31" fill="#fcfdf7"/><g fill="#566278"><ellipse cx="36" cy="47" rx="10" ry="12" transform="rotate(25 36 47)"/><ellipse cx="64" cy="47" rx="10" ry="12" transform="rotate(-25 64 47)"/></g><g fill="white"><circle cx="36" cy="47" r="4"/><circle cx="64" cy="47" r="4"/></g><g fill="#33425b"><circle cx="36" cy="48" r="2"/><circle cx="64" cy="48" r="2"/></g><path d="M45 58 Q50 54 55 58 L50 63Z M44 65 Q50 70 56 65" fill="#566278"/><path d="M69 85 L76 55 M72 67 L84 63 M74 59 L65 54" stroke="#88b877" stroke-width="4" stroke-linecap="round"/>',
        // Robot: antenna, square screen and jointed arms.
        '<path d="M50 13 L50 24" stroke="#879cba" stroke-width="4"/><circle cx="50" cy="11" r="5" fill="#ffcd79"/><g fill="#91baca"><rect x="20" y="24" width="60" height="39" rx="12"/><rect x="30" y="63" width="40" height="22" rx="7"/><rect x="11" y="36" width="8" height="19" rx="4"/><rect x="81" y="36" width="8" height="19" rx="4"/></g><rect x="27" y="30" width="46" height="27" rx="8" fill="#e9fbff"/>'+face(50,40,12)+'<g fill="#688baa"><rect x="18" y="64" width="9" height="16" rx="4"/><rect x="73" y="64" width="9" height="16" rx="4"/><rect x="34" y="82" width="10" height="6" rx="3"/><rect x="56" y="82" width="10" height="6" rx="3"/></g><circle cx="50" cy="72" r="5" fill="#ffcd79"/>',
        // Dragon: small wings, horns and spiked tail.
        '<path d="M25 63 L7 39 L7 68 L28 77 M75 63 L93 39 L93 68 L72 77" fill="#bdace2"/><path d="M24 63 L13 51 L13 65 M76 63 L87 51 L87 65" fill="none" stroke="#947fbd" stroke-width="2"/><path d="M67 81 Q85 87 90 70 L82 74 L78 64 L74 75Z" fill="#83c5aa"/><path d="M30 29 L28 13 L42 29 M58 29 L72 13 L70 29" fill="#f5d78e"/><path d="M24 51 Q19 24 50 23 Q81 24 76 51 L78 74 Q72 89 50 86 Q28 89 22 74Z" fill="#83c5aa"/><ellipse cx="50" cy="72" rx="18" ry="13" fill="#d2edbf"/>'+face(50,47,13)+'<g fill="#527865"><circle cx="46" cy="57" r="1.5"/><circle cx="54" cy="57" r="1.5"/></g>',
        // Dog: long floppy ears, muzzle and spotted coat.
        '<ellipse cx="50" cy="69" rx="27" ry="19" fill="#f4dcad"/><path d="M28 29 Q8 21 12 55 Q15 71 27 62 M72 29 Q92 21 88 55 Q85 71 73 62" fill="#b79170"/><ellipse cx="50" cy="47" rx="29" ry="27" fill="#f5e1bc"/><ellipse cx="63" cy="42" rx="13" ry="16" fill="#d9b28b"/><ellipse cx="50" cy="61" rx="16" ry="12" fill="#fff5df"/>'+face(50,45,12)+'<path d="M45 57 Q50 54 55 57 L50 62Z" fill="#64554b"/><path d="M46 65 Q50 76 54 65" fill="#e894a6"/><path d="M31 77 Q18 84 14 70" fill="none" stroke="#b79170" stroke-width="8" stroke-linecap="round"/>',
        // Penguin: tall dark silhouette, white belly and orange feet.
        '<path d="M22 59 Q6 70 16 79 L29 67 M78 59 Q94 70 84 79 L71 67" fill="#7b91ad"/><ellipse cx="50" cy="54" rx="29" ry="33" fill="#7b91ad"/><path d="M28 49 Q31 31 43 41 Q50 47 57 41 Q69 31 72 49 L71 71 Q69 84 50 84 Q31 84 29 71Z" fill="#f7fcff"/><g fill="#edbf7b"><ellipse cx="34" cy="86" rx="13" ry="5"/><ellipse cx="66" cy="86" rx="13" ry="5"/></g><g fill="#33425b"><circle cx="38" cy="48" r="3.5"/><circle cx="62" cy="48" r="3.5"/></g><path d="M44 56 Q50 52 56 56 L50 63Z" fill="#edbf7b"/><path d="M39 25 Q48 11 54 22 Q64 10 68 25" fill="#7b91ad"/>',
        // Octopus: bell head and eight curved tentacles.
        '<path d="M21 59 Q14 16 50 19 Q86 16 79 59 Q92 75 82 83 Q76 88 69 73 Q72 90 61 89 Q54 90 54 76 Q50 95 43 87 L41 76 Q37 91 28 87 Q22 84 29 71 Q15 88 11 76 Q8 70 21 59Z" fill="#d4a9e4"/><path d="M23 58 Q49 68 77 58" fill="none" stroke="#bc8fd1" stroke-width="2"/>'+face(50,45,13)+'<path d="M43 24 Q48 16 55 24" fill="none" stroke="#ebd5f4" stroke-width="5" stroke-linecap="round"/>',
        // Whale: wide body, tail flukes and water spout.
        '<path d="M74 55 Q81 53 80 39 Q89 40 89 50 Q96 44 99 49 Q97 63 81 68 Q70 89 34 83 Q9 79 10 58 Q13 37 39 39 Q66 34 74 55Z" fill="#8abddc"/><path d="M14 67 Q45 82 76 65 Q66 88 34 80 Q20 78 14 67Z" fill="#d7edf8"/><path d="M40 74 Q47 60 57 70 Q60 80 45 85Z" fill="#71a8cc"/><path d="M40 34 Q39 23 31 22 M40 34 Q42 19 51 20 M40 34 L41 13" fill="none" stroke="#8abddc" stroke-width="4" stroke-linecap="round"/><circle cx="28" cy="18" r="3" fill="#a6d9ec"/><circle cx="54" cy="16" r="3" fill="#a6d9ec"/>'+face(37,55,12),
        // Lion: flower-shaped mane and soft golden face.
        '<g fill="#df9c64"><circle cx="50" cy="21" r="14"/><circle cx="73" cy="28" r="14"/><circle cx="83" cy="51" r="14"/><circle cx="73" cy="73" r="14"/><circle cx="50" cy="82" r="14"/><circle cx="27" cy="73" r="14"/><circle cx="17" cy="51" r="14"/><circle cx="27" cy="28" r="14"/></g><circle cx="50" cy="51" r="28" fill="#f5d38b"/><g fill="#f5d38b"><circle cx="29" cy="30" r="9"/><circle cx="71" cy="30" r="9"/></g><ellipse cx="50" cy="63" rx="16" ry="12" fill="#fff0c9"/>'+face(50,48,12)+'<path d="M45 59 L55 59 L50 64Z" fill="#986747"/>',
        // Turtle: dome shell, patterned scutes and small head.
        '<g fill="#94c8a6"><ellipse cx="25" cy="78" rx="11" ry="8"/><ellipse cx="72" cy="78" rx="11" ry="8"/><path d="M21 65 L10 71 L20 76Z"/></g><path d="M18 68 Q15 26 50 27 Q85 26 82 68 Q50 83 18 68Z" fill="#a7c68f"/><path d="M50 34 L65 43 L63 60 L49 67 L35 58 L35 43Z" fill="#d7dfa7" stroke="#78a483" stroke-width="2"/><path d="M35 43 L24 36 M65 43 L75 37 M35 58 L22 65 M63 60 L78 67 M49 67 L50 74" stroke="#78a483" stroke-width="2"/><ellipse cx="66" cy="65" rx="23" ry="19" fill="#a9d5ae"/>'+face(67,61,9),
        // Unicorn: tall horn, rainbow forelock and cloudlike muzzle.
        '<path d="M39 28 L50 5 L59 28Z" fill="#f1d697"/><path d="M45 17 L54 20 M42 24 L57 27" stroke="#d4b771" stroke-width="2"/><path d="M24 42 L18 18 L39 29 M61 29 L82 18 L76 42" fill="#ddd9f1"/><path d="M25 29 L24 23 L34 31 M66 31 L76 23 L75 29" fill="#f1bdcf"/><path d="M20 51 Q18 23 50 24 Q82 23 80 51 L77 75 Q67 88 50 84 Q33 88 23 75Z" fill="#ece7f8"/><path d="M33 31 Q41 17 51 26 Q61 18 67 32 Q63 45 55 39 Q51 33 44 42Z" fill="#baa5e4"/><path d="M43 28 Q49 21 54 28 L51 39 L44 42Z" fill="#f2b2cf"/><path d="M54 28 Q62 22 66 31 L61 38 L55 39Z" fill="#9dcecf"/><ellipse cx="50" cy="66" rx="23" ry="16" fill="#faf5ff"/>'+face(50,49,13)+'<g fill="#a19ab4"><circle cx="42" cy="66" r="2"/><circle cx="58" cy="66" r="2"/></g>'
    ];
    var snack = window.c408SnackAvatars || {labels: [], images: []};
    var festival = window.c408FestivalAvatars || {labels: [], images: []};
    var study = window.c408StudyAvatars || {labels: [], images: []};
    var park = window.c408ParkAvatars || {labels: [], images: []};
    var baseCount = labels.length;
    var allLabels = labels.concat(snack.labels, festival.labels, study.labels, park.labels);
    var pictures = snack.images.concat(festival.images, study.images, park.images);
    // Series are contiguous index ranges; opening a series makes its avatars drawable.
    var series = [{id: 'classic', name: '經典夥伴', from: 0, count: baseCount}];
    if (snack.labels.length) series.push({id: 'snack', name: '台灣點心精靈', from: baseCount, count: snack.labels.length});
    if (festival.labels.length) series.push({id: 'festival', name: '台灣常見節慶', from: baseCount + snack.labels.length, count: festival.labels.length});
    if (study.labels.length) series.push({id: 'study', name: '課堂學習精靈', from: baseCount + snack.labels.length + festival.labels.length, count: study.labels.length});
    if (park.labels.length) series.push({id: 'park', name: '遊樂園精靈', from: baseCount + snack.labels.length + festival.labels.length + study.labels.length, count: park.labels.length});
    function picture(index) { return pictures[Number(index) - baseCount] || null; }
    function seriesOf(index) {
        var n = Number(index);
        for (var i = 0; i < series.length; i++) if (n >= series[i].from && n < series[i].from + series[i].count) return series[i].id;
        return null;
    }
    function svg(index) {
        var n = Number(index);
        if (!Number.isInteger(n) || n < 0 || n >= allLabels.length) n = 0;
        var head = '<svg viewBox="0 0 100 100" xmlns="http:/'+'/www.w3.org/2000/svg" aria-label="'+allLabels[n]+'" role="img">';
        if (n >= baseCount) return head + '<image href="' + pictures[n - baseCount] + '" x="0" y="0" width="100" height="100"/></svg>';
        return head + (n < 8 ? original(n) : shadow + bodies[n-8]) + '</svg>';
    }
    window.c408PointAvatars = {labels: allLabels, svg: svg, series: series, seriesOf: seriesOf, picture: picture, count: allLabels.length};
})();
