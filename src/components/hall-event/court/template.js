export const template = `<style>
*{box-sizing:border-box}:host{margin:0;height:100%;display:grid;place-items:center;background:#091111;color:#fff4db;font:14px system-ui}main{width:min(100vw,calc(177.77dvh - 65px));position:relative}canvas{display:block;width:100%}#world{cursor:crosshair}header,footer,nav,.row,.bar{display:flex;align-items:center;gap:9px}header,footer{position:absolute;background:#0b1918f7;border:1px solid #997143;border-radius:14px;padding:7px 12px;box-shadow:0 5px 20px #12080966}header{top:1%;left:1%;width:98%}footer{bottom:1%;left:50%;transform:translateX(-50%);white-space:nowrap}button{cursor:pointer;background:#172b28;color:#fffaed;border:1px solid #405349;font:600 13px system-ui;padding:9px 14px;border-radius:9px}button:hover,.active{border-color:#f8c86d;background:#373527;color:#ffda91}button:disabled{opacity:.5;cursor:auto}b,h2,h3{font-family:Georgia;color:#ffdfa4;margin:0}b{font-size:20px}.gold{background:linear-gradient(#ffe198,#e3a954);border-color:#ffd387;color:#291a0a}.gold:hover{background:#ffdd96;color:#091714}small{font-size:11px;letter-spacing:1.5px;color:#adbfb6}#status{color:#93e5b3;margin-right:auto}dialog{background:linear-gradient(130deg,#142e28,#091917);color:inherit;border:1px solid #b99054;border-radius:20px;padding:24px;width:min(1010px,96vw);max-height:95dvh}dialog::backdrop{background:#060d10b8;backdrop-filter:blur(5px)}.bar{justify-content:space-between}.grid{margin:16px 0;display:grid;grid-template-columns:38% 1fr;gap:26px}#preview{background:radial-gradient(ellipse at 50% 37%,#ac7945,#3e3524 48%,#112521 81%);border:1px solid #8e764a;border-radius:14px;margin-bottom:10px}nav button{flex:1;padding:8px 4px}h2{font-size:27px}h3{font-size:17px;margin:15px 0 8px}.tile{padding:0;flex:1;overflow:hidden;background:linear-gradient(#25453b,#142722)}.tile.active{box-shadow:inset 0 0 0 1px #efbd68;background:radial-gradient(#b08b49,#53432c)}.tile span{display:block;font-size:12px;padding:5px 0 7px}.dot{width:31px;height:31px;border-radius:50%;padding:0;border:2px solid #ffffff40}.dot.active{outline:2px solid #f7c974;outline-offset:3px}.palette{gap:15px;flex-wrap:wrap;padding:5px}input{width:36px;background:#142821;border:1px solid #846c47;border-radius:6px}#actions{border-top:1px solid #ffffff28;padding-top:16px}.row .gold{margin-left:auto}#actions small{margin-right:auto}.mini{display:none}
@media(max-width:940px){small{display:none}header,footer{font-size:11px;padding:4px;gap:5px}button{font-size:12px;padding:6px 8px}b{font-size:14px}.grid{gap:12px}dialog{padding:14px}}
@media(max-width:680px){.grid{display:block}#preview{width:180px;margin:auto auto 8px}header,footer{position:static;transform:none;width:100%;justify-content:center;flex-wrap:wrap}header b{display:none}.row{gap:5px}.palette{gap:12px}.tile span{font-size:10px}#actions{flex-wrap:wrap}#actions button{font-size:11px}}
.tile canvas{max-height:8dvh;object-fit:contain}h3{margin:9px 0 5px}.grid{margin:9px 0}dialog{padding:18px}.palette{padding:3px}@media(min-width:681px){#preview{height:min(41dvh,375px);object-fit:contain}.tile canvas{max-height:7dvh}h3{font-size:15px}.tile span{padding:3px 0 5px}} #faces .tile canvas{max-height:6dvh} #tabs{margin-bottom:14px}#tabs button{padding:11px}#options h3{margin:14px 0 8px}.tile canvas{max-height:9dvh}.tile span{padding:5px}#preview{height:min(45dvh,400px)}@media(max-width:680px){#preview{height:185px}#tabs{margin-top:14px}.tile span{padding:3px 0;font-size:10px}#tabs button{padding:7px}} button[aria-pressed=true]{color:#93fbb3;border-color:#5db181;background:#144f35}#views{gap:4px}#views button{font-size:12px}#views{flex-wrap:wrap}@media(max-width:680px){#views button{font-size:11px}} @media(max-width:1150px){footer small{display:none}}@media(max-width:700px){footer{flex-wrap:wrap}} #notice{position:absolute;bottom:14%;left:50%;transform:translateX(-50%);background:#112824fa;border:1px solid #ba9559;padding:10px;border-radius:12px;text-align:center;width:max-content;max-width:95%}#mic.live{color:#80ffbc;border-color:#41d791}@media(max-width:950px){header b{display:none}header{flex-wrap:wrap}footer{flex-wrap:wrap;justify-content:center}} dialog{width:min(1110px,98vw);padding:19px 24px;background:radial-gradient(ellipse at 0 0,#203e35,#101f1d 59%,#0c1a19)}
.grid{grid-template-columns:37% 1fr;gap:22px;margin:14px 0}
.grid section{min-width:0}
#preview{height:min(56dvh,540px);object-fit:contain;background:radial-gradient(ellipse at 50% 46%,#a07945,#493622 48%,#102322 83%);margin-bottom:12px}
#tabs{gap:4px;margin:0;border-bottom:1px solid #806343;padding-bottom:10px;flex-wrap:wrap}
#tabs button{padding:10px 6px;font-size:13px;flex:auto}
#views button{flex:1 0 21%;padding:9px;font-size:13px}
#options{height:min(57dvh,530px);overflow:auto;scrollbar-color:#ae9056 #122321;padding:0 8px 10px 1px}
#options h3{font-size:17px;margin:14px 0 8px}
.tiles{display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:7px}
.tile canvas{height:clamp(48px,8.7dvh,95px);max-height:none;object-fit:contain}
.tile span{padding:3px 2px 7px}.tile{background:radial-gradient(ellipse at center,#28443b,#152b29)}
#options .palette{margin:6px 2px 13px;gap:13px}
#options p{color:#c1cdc2;line-height:1.55}
#actions{padding-top:12px}
@media(max-width:840px){.grid{gap:12px}#tabs button,#views button{font-size:11px;padding:7px 5px}.tile span{font-size:10px}.tiles{gap:4px}dialog{padding:12px}}
@media(max-width:680px){#preview{height:24dvh;width:100%;margin:0 0 5px}#options{height:36dvh}#views button{padding:6px 2px}#tabs{margin-top:7px;gap:2px;padding-bottom:5px}.tile canvas{height:49px}.tiles{grid-template-columns:repeat(3,minmax(0,1fr))}.grid{margin:6px 0}#actions{padding-top:6px}h2{font-size:20px}}
.fitting{display:grid;grid-template-columns:1fr auto;gap:6px;border:1px solid #776342;padding:9px 12px;border-radius:10px;margin-top:9px;align-items:center}.fitting label{display:grid;grid-template-columns:70px 1fr 40px;grid-column:span 2;align-items:center;font-size:13px}.fitting input{width:95%;accent-color:#f4c57c}.fitting button{font-size:11px;padding:4px 8px}.fitting output{text-align:right;color:#f4c57c}@media(min-width:681px) and (max-width:1120px){footer small{display:none}footer{gap:4px;padding:5px}footer button{font-size:12px;padding:6px}} </style>

<main><div id="roomScene"><canvas id=world width=1920 height=1080></canvas>
<button class="hot" id="tv0" style="left:29.6%" aria-label="TV 1"></button>
<button class="hot" id="tv1" style="left:43.8%" aria-label="TV 2"></button>
<button class="hot" id="tv2" style="left:58.2%" aria-label="TV 3"></button>
<button class="hot" id="toolsHot" aria-label="Bancada de configurações"></button><button class="hot" id="glassHot" aria-label="Espelho da Corte"></button>
<header><b>♛ M&N　 Salão da Corte</b><span id=status>Fora da chamada</span><small><span id=linkState></span></small><button id=games>Jogos</button><button id=chat>Chat</button><button id=back3d>Salão 3D</button><button id=tourBtn>Tour</button><button id=modeBtn>Clássico</button><button id=settings13 aria-label="Configurações">⚙</button><button id=day></button><button id=edit class=gold>Meu avatar</button></header>
<footer><small id=voiceLabel></small><button id=mic>Ativar mic</button><button id=sound>Ouvir áudio</button><button id=trigger>Emote ✦</button><button id=cam>Câmera</button><button id=share>Transmitir TV</button><button id=swapTable>Mesa menor</button><button hidden id=returnBtn>Voltar ao banco</button><button class=gold id=seat>Sentar</button></footer><div id=notice role=status hidden></div></main>
<style>#glassBox{width:min(690px,94vw)}
#reflection{border:1px solid #ac8144;border-radius:48% 48% 12px 12px;background:#121e28}
#glassBox nav{margin-top:12px;flex-wrap:wrap}
.hot{position:absolute;top:9.6%;height:13.5%;width:12.6%;background:transparent;border:0}
.hot:hover,.hot:focus-visible{background:#ffde7b0c;box-shadow:0 0 12px #ffdc72;outline:2px solid #ffc969}
#glassHot{top:26%;left:86.8%;width:7.1%;height:25%;border-radius:45% 45% 12px 12px}

#roomScene{position:relative}
</style>
<dialog id="glassBox" aria-labelledby="glassTitle"><div class="bar"><h2 id="glassTitle">Espelho da Corte</h2><button id="closeGlass">Fechar ✕</button></div><canvas id="reflection" width="980" height="720"></canvas>
<nav><button id="turnGlass">Ver costas</button><button id="styleGlass" class="gold">Personalizar avatar</button></nav></dialog>
<dialog id=editor><div class=bar><h2>Meu avatar</h2><small>ATELIÊ DA CORTE</small><button id=closeBtn aria-label=Fechar>✕</button></div>
<div class=grid><section><canvas id=preview width=720 height=780></canvas><nav id=views></nav></section><section><nav id=tabs></nav><div id=options></div></section></div>
<div id=actions class=row><button id=reset>Restaurar</button><button id=undo>Desfazer</button><small>Prévia local</small><button class=gold id=save>Salvar e voltar</button></div></dialog>
<style>
#gate,#guide{position:fixed;inset:0;margin:0;border:0;max-width:none;max-height:none;width:100%;height:100dvh;padding:0;border-radius:0;background:none}
#gate::backdrop,#guide::backdrop{background:transparent;backdrop-filter:none}
#gate[open]{display:grid;place-items:center;background:radial-gradient(ellipse at center,#08231ee8,#040b10fa 77%);text-align:center;overflow:auto}
#gate article{margin:auto;padding:20px 8px;max-width:94vw}
#gate h1{font:normal clamp(34px,6vmin,68px)/1.12 Georgia;margin:10px 0;color:#ffe2a4;text-shadow:0 4px 24px #ffba582d}

#gate p{margin:10px auto 20px;max-width:40ch;font-size:clamp(14px,2vmin,17px)}
#gate nav{justify-content:center;flex-wrap:wrap}
#gate button{flex:none;padding:12px 18px}
#gate #plain{border:0;color:#d8c599;background:transparent;text-decoration:underline;text-underline-offset:4px}
.crest{letter-spacing:4px;text-transform:uppercase;font:600 11px system-ui;color:#eecb80}
#arch{width:min(37dvh,62vw,350px);aspect-ratio:4/5;position:relative;margin:26px auto 32px;border:2px solid #f9d589;border-radius:52% 52% 7px 7px;box-shadow:0 0 0 5px #102821,0 0 0 6px #937141,0 0 80px #49e7a959}
#arch canvas{height:100%;border-radius:inherit}
#arch:after{content:"✦";position:absolute;top:-21px;left:calc(50% - 17px);width:34px;line-height:34px;border:1px solid #f1c777;border-radius:50%;background:#112924;color:#ffe3a5;font-size:23px}
#gate[open] #arch{animation:arrive .65s ease-out both}
@keyframes arrive{from{opacity:.1;transform:translateY(15px) scale(.93)}}
#guide{overflow:hidden}
#spot{position:absolute;box-shadow:0 0 0 200vmax #030912cd,0 0 18px #ffda88 inset;outline:2px solid #ffd684;border-radius:12px}
#tip{position:absolute;width:min(352px,calc(100vw - 20px));background:linear-gradient(130deg,#17362f,#0c1918);border:1px solid #c29a59;border-radius:15px;box-shadow:0 12px 35px #0007;padding:18px}
#tip h2{margin-top:6px}
#tip p{margin:8px 0 16px}
#tip nav button{padding:8px;flex:1;white-space:nowrap}
#tip nav button:first-child{background:none;border:0;color:#dbccaf}
#pointer{position:absolute;color:#ffda84;font-size:28px;line-height:26px;transform:translateX(-50%);text-shadow:0 2px 4px #000}
#prefs{width:min(430px,94vw)}
#prefs select,#prefs label{display:block;width:100%;margin-top:10px;color:#f3e6c9}
#prefs select{padding:10px;border-radius:9px;background:#0a1818;border:1px solid #59634c}
#prefs nav{margin-top:16px;flex-wrap:wrap}
#prefs input{accent-color:#f7c669}
#toolsHot{top:19%;left:2%;width:18%;height:35%}






@media(max-width:1150px){header small,header b{display:none}header button{padding:7px 9px}}
@media(max-width:900px){#status{font-size:10px}header{gap:4px}header button{padding:5px 6px}}
@media(max-height:490px){#gate article{display:grid;grid-template-columns:auto auto;column-gap:24px;align-items:center}#arch{grid-column:1;grid-row:1/7;width:29dvw;max-width:54dvh}#tip{padding:10px}#tip p{margin:4px 0 8px;line-height:1.25}#tip h2{font-size:17px}}
@media(prefers-reduced-motion:reduce){#gate[open] #arch{animation:none}}
</style>

<dialog id="gate" aria-labelledby="gateTitle"><article>
<div class="crest">M&amp;N　 ✦　 Salão 3.3.0</div>
<div id="arch"><canvas id="gateway" width="560" height="700"></canvas></div>
<h1 id="gateTitle">Salão da Corte</h1><p>Escolha seu lugar à mesa, encontre a turma e explore o salão sem sair da chamada.</p>
<nav><button class="gold" id="enterHall">Entrar e ver o tour →</button><button id="jumpHall">Pular tour</button></nav>
<button id="plain">Usar modo clássico</button>
</article></dialog>
<dialog id="guide" aria-labelledby="stepTitle"><div id="spot"></div><span id="pointer"></span><article id="tip"><div aria-live="polite"><div class="crest" id="progressText"></div><h2 id="stepTitle"></h2><p id="explain"></p></div><nav><button id="skipStep">Pular tour</button><button id="prevStep">Voltar</button><button class="gold" id="nextStep">Avançar</button></nav></article></dialog>
<dialog id="prefs" aria-labelledby="prefsTitle"><div class="bar"><h2 id="prefsTitle">Configurações</h2><button id="donePrefs">Fechar ✕</button></div>
<label>Iluminação<select id="skyMode"><option value="auto">Automática · relógio local</option><option value="day">Sempre dia</option><option value="night">Sempre noite</option></select></label>
<label>Qualidade do salão<select id="quality14"><option value="auto">Adaptativa</option><option value="eco">Econômica</option><option value="high">Alta · 1080p</option></select></label><p id="clockHint"></p><label><input type="checkbox" id="effectsToggle"> Animar brasas e fogos nas janelas</label>
<nav><button id="callOptions">Áudio da chamada</button><button id="replayGate">Rever portal</button><button id="replayTour">Rever tour</button><button id="classicBtn">Modo clássico</button></nav></dialog>
<style>
:host{display:grid;width:100%;height:100%;min-height:0;overflow:hidden}
main{width:min(100%,calc((100dvh - var(--mn-titlebar-height,0px))*16/9))}
header,footer{max-width:99%}
header{flex-wrap:wrap}
header b{font-size:16px}
@media(max-width:1320px){header b,header small,footer small{display:none}header button,footer button{padding:6px 8px;font-size:12px}}
@media(max-width:960px){header,footer{gap:3px}header button,footer button{padding:5px;font-size:11px}#status{display:none}}
</style>
<style>#glassBox{width:min(690px,94vw)}#glassBox .bar{display:flex;margin-bottom:12px}#glassBox .bar button{margin-left:auto}</style>`;
