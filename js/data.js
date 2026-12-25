/* 게임 데이터: 수치는 강화 수치표(팩 구성, 테두리·판매, 정령 가루, 랭크 감정, 능력 수치)와 같다.
   Steam(Electron)으로 옮길 때는 ASSET 경로만 로컬 파일(assets/...)로 바꾸면 된다. */
window.GD = (() => {
  const B = f => 'img/' + f;   // 그림은 이 폴더의 img/ 안에 있다 (2026-12-18 로컬화)
  const SPIRITS = [
    { id:'pong', awake:[B('spirits/pong_awake.png'),62], awakeN:[2,2],   name:'퐁',    rank:1,  type:'자연', rate:.175, img:[B('spirits/pong.png'),45], shiny:[B('spirits/pong_shiny.png'),45],
      ab:['재채기','같은 계열과 붙으면 서열 차이 N 이하일 때 승리',[0,0,1,1,2]], sab:['먼지 응원','이기면 다음 N라운드 동안 상성에서 져도 무승부',1] },
    { id:'torong', awake:[B('spirits/torong_awake.png'),46], awakeN:[2,2], name:'또롱',  rank:2,  type:'물',   rate:.175, img:[B('spirits/torong.png'),70], shiny:[B('spirits/torong_shiny.png'),25],
      ab:['눈물 반격','지면 다음 라운드 시작 전 상대 손패 N장의 계열을 봄',[1,1,1,2,2]], sab:['용기의 다이빙','승점에서 지고 있을 때 내면 상성에서 져도 무승부 (한 판에 N번)',1] },
    { id:'saesun', awake:[B('spirits/saesun_awake.png'),51], awakeN:[2,1], name:'새순',  rank:3,  type:'자연', rate:.175, img:[B('spirits/saesun.png'),30], shiny:[B('spirits/saesun_shiny.png'),25],
      ab:['아침잠','첫 N라운드 안에 내면 상성에서 져도 무승부',[1,1,1,2,2]], sab:['만개','이기면 버린 카드 1장을 손패로 되돌림 (한 판에 N번)',1] },
    { id:'kongbul', awake:[B('spirits/kongbul_awake.png'),50], awakeN:[6,2],name:'콩불',  rank:4,  type:'불',   rate:.175, img:[B('spirits/kongbul.png'),45], shiny:[B('spirits/kongbul_shiny.png'),41],
      ab:['불끈','같은 계열과 붙으면 서열 +N',[2,3,3,4,5]], sab:['불꽃 꼬치','자연 계열을 이기면 승점 +1 (한 판에 N번)',1] },
    { id:'mungge', awake:[B('spirits/mungge_awake.png'),35], awakeN:[2,1], name:'뭉게',  rank:5,  type:'물',   rate:.22/3, img:[B('spirits/mungge.png'),39], shiny:[B('spirits/mungge_shiny.png'),61],
      ab:['구름 엿보기','라운드 시작 전 상대 손패 N장 엿보기',[1,1,1,1,2]], sab:['소풍 낮잠','지면 무승부로 바꿈 (한 판에 N번)',1] },
    { id:'hwiri', awake:[B('spirits/hwiri_awake.png'),25], awakeN:[2,3],  name:'휘리',  rank:6,  type:'자연', rate:.22/3, img:[B('spirits/hwiri.png'),40], shiny:[B('spirits/hwiri_shiny.png'),40],
      ab:['바람 수다','공개 후 내 계열을 원하는 계열로 바꿈 (한 판에 N번)',[1,1,1,1,2]], sab:['생방송','대결 시작 시 상대 손패 N장의 계열 공개',2] },
    { id:'jjirit', awake:[B('spirits/jjirit_awake.png'),45], awakeN:[2,2], name:'찌릿',  rank:7,  type:'불',   rate:.22/3, img:[B('spirits/jjirit.png'),46], shiny:[B('spirits/jjirit_shiny.png'),46],
      ab:['찌릿 장난','이기면 다음 N라운드 동안 상대 카드의 능력을 막음',[1,1,1,2,2]], sab:['과학 쇼','비기면 승리 (한 판에 N번)',1] },
    { id:'luna', awake:[B('spirits/luna_awake.png'),53], awakeN:[2,2],   name:'루나',  rank:8,  type:'물',   rate:.035, img:[B('spirits/luna.png'),58], shiny:[B('spirits/luna_shiny.png'),46],
      ab:['달빛 집중','마지막 라운드에 내면 상성을 무시하고 서열 +N으로 비교',[0,0,1,1,2]], sab:['달의 공주','상대 서열이 8 이상이면 상성을 무시하고 서열 +N으로 비교',1] },
    { id:'sola', awake:[B('spirits/sola_awake.png'),35], awakeN:[5,2],   name:'솔라',  rank:9,  type:'불',   rate:.035, img:[B('spirits/sola.png'),40], shiny:[B('spirits/sola_shiny.png'),40],
      ab:['스타의 여유','상성에서 져도 서열이 N 이상 높으면 승리',[6,6,6,5,5]], sab:['마지막 주자','4라운드나 5라운드에 이기면 승점 +1 (한 판에 N번)',1] },
    { id:'aurora', awake:[B('spirits/aurora_awake.png'),30], awakeN:[1,2], name:'오로라',rank:10, type:'자연', rate:.01, img:[B('spirits/aurora.png'),40], shiny:[B('spirits/aurora_shiny.png'),40],
      ab:['완벽주의','이기면 승점 2, 지면 상대가 승점 N',[2,2,2,1,1]], sab:['환영사','대결 시작 시 내 손패 무작위 N장의 계열을 원하는 계열로 바꿈',1] },
  ];
  const ITEMS = [
    ['먼지투성이 지우개','퐁',B('items/item_00.png'),52],
    ['그을린 급식 우유','콩불',B('items/item_01.png'),55],
    ['눈물 젖은 시험지','또롱',B('items/item_02.png'),50],
    ['구름 솜 실내화','뭉게',B('items/item_03.png'),55],
    ['정전기 몽당연필','찌릿',B('items/item_04.png'),52],
    ['리본 감긴 리코더','휘리',B('items/item_05.png'),55],
    ['새싹 돋은 분필','새순',B('items/item_06.png'),75],
    ['별빛 반창고','루나',B('items/item_07.png'),50],
    ['반짝이 사인펜','솔라',B('items/item_08.png'),52],
    ['무지개 클립','오로라',B('items/item_09.png'),50],
    ['작은 손종','학교',B('items/item_10.png'),35],
    ['분실물 열쇠고리','학교',B('items/item_11.png'),60],
  ].map(([name,who,img,pos],i)=>({id:i,name,who,img,pos}));
  const SERIES = [
    { id:'classroom', name:'교실 시리즈', locker:'img/locker_classroom.png', img:'img/pack_classroom.png', tear:6.9, aspect:568/853 },
    { id:'club',      name:'동아리 시리즈', locker:'img/locker_club.png', img:'img/pack_club.png', tear:6.1, aspect:580/856 },
    { id:'council',   name:'학생회 시리즈', locker:'img/locker_council.png', img:'img/pack_council.png', tear:7.9, aspect:618/890 },
  ];
  const FRAMES = ['일반','희귀','영웅','전설','전설'];   // 4 = 전설 테두리 ★4 (강화로만)
  // 학교 지도: need = 장소를 여는 데 필요한 바인더 칸 수 (60칸 기준). 장소 이름·칸 수·보상은 모두 테스트용 임시값이다.
  // id는 저장에 남으므로 이름을 바꿔도 id는 그대로 둔다. at = 지도 위 위치(%), pack = 카드팩 시리즈 번호, find = 보상을 찾았을 때의 문장
  // hide = 숨바꼭질에 나오는 정령. 그림이 준비된 장소에만 적고 hide-and-seek/index.html의 PLACES와 맞춘다. 없으면 '조사하기'로 보상을 받는다
  // rewards = 장소를 처음 끝냈을 때 한꺼번에 받는 보상. 순서는 저장(found)에 남으므로 바꾸지 않는다
  const SCHOOL = { slots: 60, rewards: [{ gold: 50 }, { dust: 10 }, { pack: 1 }], places: [
    { id:'classroom', name:'교실', need:0, at:[50,74], pack:0, text:'내 자리와 칠판이 있는 곳이에요.',
      find:'사물함 위에 카드팩 하나가 놓여 있어요.', hide:['pong','hwiri','mungge'] },
    { id:'corridor', name:'준비실 복도', need:0, at:[25,70], pack:0, text:'준비실 앞으로 길게 이어진 복도예요.',
      find:'오래된 상자 뒤에 카드팩이 끼어 있어요.', hide:['pong','hwiri','mungge','torong'] },
    { id:'library', name:'도서관', need:4, at:[14,25], pack:1, text:'책장이 천장까지 닿는 조용한 방이에요.',
      find:'맨 위 칸 책 뒤에 카드팩이 숨어 있어요.', hide:['pong','hwiri','mungge','torong','luna'] },
    { id:'stairs', name:'바람 계단', need:10, at:[40,24], pack:1, text:'계단을 오르면 바람이 옷자락을 당겨요.',
      find:'바람에 날아온 카드팩을 붙잡았어요.', hide:['pong','hwiri','mungge','torong','luna','saesun'] },
    { id:'forest', name:'안개 낀 숲', need:18, at:[85,28], pack:2, text:'나무 사이로 옅은 안개가 흘러요.',
      find:'나무 구멍 속에 카드팩이 들어 있어요.', hide:['pong','hwiri','mungge','torong','luna','saesun','kongbul','jjirit'] },
    { id:'hall', name:'대강당', need:28, at:[74,68], pack:2, text:'넓은 마루와 높은 무대가 있어요.',
      find:'무대 뒤 상자에서 카드팩을 찾았어요.', hide:['pong','hwiri','mungge','torong','luna','saesun','kongbul','jjirit','sola','aurora'] },
  ] };
  return {
    SPIRITS, ITEMS, SERIES, FRAMES, SCHOOL,
    WAGER: { easy: 0, normal: 1, hard: 2, expert: 3, legend: 4 },   // 쟁탈전 단계별로 거는 카드의 별
    LOCKER: B('locker.png'),
    PACK: {
      price: 200,
      slotChance: [.2,.3,.4,.5],          // 1~4번째 자리 캐릭터 확률 (나머지 꽝)
      frameRate: [.70,.22,.07,.01],         // 1~4번째 자리 테두리 확률
      jackpot: [0,.20,.10,.05],             // 5번째 자리 (일반·희귀·영웅·전설), 나머지 꽝
      pity: [.65,.20,.10,.05],              // 1~4번째가 모두 꽝일 때 5번째
      shiny: .05,
      boxPacks: 6,
      boxPrice: 1100,                       // 사물함 박스 (팩 6개, 팩 낱개보다 100골드 쌈)
    },
    ECON: {
      startGold: 2000,
      sell: [10,40,150,600,600], shinyMult: 3, mintBonus: .5,
      dust: [5,20,80,400,400], shinyDust: 5,
      junkGold: 1, junkDust: 2,   // 꽝: 팔면 1골드, 분해하면 정령 가루 2
      gradeCost: 1, gradeWait: 3,           // 감정 비용(판매가 배수), 팩 3개 뜯으면 결과
      // 강화 단계 시트: ★0→★1 … ★4→각성. cards=같은 정령 중복 카드, p=기본 성공 확률
      enhance: [ {cards:1,gold:100,p:1}, {cards:1,gold:200,p:.9}, {cards:2,gold:300,p:.8}, {cards:3,gold:800,p:.6}, {cards:5,gold:2000,p:.05} ],
      cheer: .1, great: .05, greatRefund: .5,
      dustBoost: { cost: [20,40,80,160,400], add: .1, max: 2 },   // 정령 가루 뿌리기: 한 번에 +10%, 두 번까지 (가정, 시트에 아직 없음)                      // 각성 단계에서 추억 조각 5개 = 중복 카드 1장 (가정, 시트에 아직 없음)
      gradeOdds: { 최상:[.4,.4,.2,0], 보통:[.05,.3,.45,.2] }, ranks:['S','A','B','C'], rankMult:[4,2.5,1.5,1],   // 랭크 카드 판매 배율 (최상 보너스 대신)
    },
  };
})();
