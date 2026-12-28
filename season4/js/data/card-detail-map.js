/**
 * Runtime resolver mapping cardSchedules items (50 items across Day 1-6) and places
 * to 6 tailored 1-page magazine card templates.
 *
 * Security invariant: ZERO hardcoded booking numbers, phone numbers, real names, or budget figures.
 * All sensitive/reservation fields are resolved dynamically from decrypted familyData at runtime.
 */

export const CARD_TEMPLATE_META = Object.freeze({
  flight: {
    id: 'flight',
    label: '보딩패스 안내',
    headerCls: 'bg-gradient-to-br from-ocean-800 to-sky-700 text-white',
    badgeCls: 'bg-sky-100 text-sky-900 border-sky-200',
    accentBorder: 'border-sky-200',
    icon: '✈️'
  },
  van: {
    id: 'van',
    label: '이동·픽업 티켓',
    headerCls: 'bg-gradient-to-br from-indigo-900 to-indigo-700 text-white',
    badgeCls: 'bg-indigo-100 text-indigo-900 border-indigo-200',
    accentBorder: 'border-indigo-200',
    icon: '🚐'
  },
  stay: {
    id: 'stay',
    label: '숙소 컨시어지',
    headerCls: 'bg-gradient-to-br from-emerald-900 to-teal-700 text-white',
    badgeCls: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    accentBorder: 'border-emerald-200',
    icon: '🏨'
  },
  meal: {
    id: 'meal',
    label: '매거진 메뉴 가이드',
    headerCls: 'bg-gradient-to-br from-orange-800 to-sunset-700 text-white',
    badgeCls: 'bg-orange-100 text-orange-900 border-orange-200',
    accentBorder: 'border-orange-200',
    icon: '🍽️'
  },
  voucher: {
    id: 'voucher',
    label: '바우처 · 쇼핑 가이드',
    headerCls: 'bg-gradient-to-br from-rose-900 to-amber-700 text-white',
    badgeCls: 'bg-amber-100 text-amber-900 border-amber-200',
    accentBorder: 'border-amber-200',
    icon: '🎟️'
  },
  brochure: {
    id: 'brochure',
    label: '트래블 브로슈어',
    headerCls: 'bg-gradient-to-br from-teal-900 to-ocean-700 text-white',
    badgeCls: 'bg-teal-100 text-teal-900 border-teal-200',
    accentBorder: 'border-teal-200',
    icon: '🌴'
  }
});

function pickTemplate(kind) {
  if (kind === 'flight') return 'flight';
  if (kind === 'van') return 'van';
  if (kind === 'stay') return 'stay';
  if (kind === 'meal') return 'meal';
  if (kind === 'spa' || kind === 'shop') return 'voucher';
  return 'brochure';
}

function existingPlaces(ids, familyData) {
  const map = familyData?.places || {};
  return ids.filter(id => Boolean(map[id]));
}

export function resolveCardItemDetailSpec(dayKey, item, familyData) {
  const dk = String(dayKey || '1');
  const title = String(item?.title || '');
  const sub = String(item?.sub || '');
  const text = `${title} ${sub}`;
  const kind = String(item?.kind || 'activity');
  const template = pickTemplate(kind);

  let placeIds = [];
  let accomId = null;
  let vehicleIndices = [];
  let guideTab = null;
  let guideLabel = '';
  let heroImg = `./assets/map_day${dk}.jpg`;
  let phraseCat = null;
  let showShoppingList = false;
  let showBuggyContacts = false;
  let checklistTips = [];

  if (template === 'flight') {
    placeIds = existingPlaces(['pqc_airport'], familyData);
    guideTab = 'home';
    guideLabel = '개요·항공·환율 탭';
    phraseCat = 'taxi';
    checklistTips = [
      '여권 유효기간 6개월 이상 & 온라인 사전입국신고(PAI) QR 캡처를 미리 확인하세요.',
      '보조배터리·충전기·어르신 복용약은 위탁이 아닌 기내 수하물에 꼭 보관하세요.',
      '푸꾸옥 국제공항은 시차가 한국보다 2시간 느리며 220V 콘센트를 그대로 사용합니다.'
    ];
  } else if (template === 'van') {
    guideTab = 'bookings';
    guideLabel = '차량·예약 전체 보기';
    phraseCat = 'taxi';
    if (text.includes('공항') && text.includes('픽업')) {
      vehicleIndices = [0, 1];
      placeIds = existingPlaces(['pqc_airport', 'ara_hotel'], familyData);
      checklistTips = [
        '도착 게이트 출구에서 피켓 성함·예약처를 확인한 뒤 탑승하세요.',
        '양팀 도착 시간이 달라 서울팀이 먼저 소나시 아라호텔로 선이동합니다.',
        '트렁크 적재 후 휴대폰·여권·지갑 소지 여부를 꼭 다시 확인하세요.'
      ];
    } else if (text.includes('렌트카') || text.includes('4시간')) {
      vehicleIndices = [2];
      placeIds = existingPlaces(['ara_hotel', 'kingkong_sonasea', 'agarwood_village', 'bee_farm', 'lunasol'], familyData);
      guideTab = 'planner';
      guideLabel = '2일차 지도 플래너';
      checklistTips = [
        '아라호텔 로비 짐 픽업 후 킹콩마트→침향마을→벌꿀농장→루나솔 순서로 이동합니다.',
        '생수·간식·과일은 킹콩마트에서 구매해 바로 차량에 적재하면 체력 소모를 줄일 수 있습니다.',
        '하차 전 차량 내 여권·선글라스·충전기 분실 여부를 확인하세요.'
      ];
    } else if (text.includes('셔틀')) {
      placeIds = existingPlaces(['new_world', 'cielo'], familyData);
      heroImg = './assets/sunset_main_map.jpg';
      guideTab = 'sunset';
      guideLabel = '선셋타운 가이드';
      checklistTips = [
        '리조트 무료 셔틀은 탑승 정원·출발 시각을 10분 전 로비에서 재확인하세요.',
        '씨엘로 예약 시간 전 도착이 중요하며, 조기 복귀 희망 인원은 귀환 셔틀 시각을 맞춰 두세요.'
      ];
    } else if (text.includes('마사지') && text.includes('공항')) {
      placeIds = existingPlaces(['ocean_spa', 'seoul_spa', 'pqc_airport'], familyData);
      checklistTips = [
        '짐 픽업 후 캐리어 개수(수하물)를 전원 확인하고 공항으로 이동합니다.',
        '국제선 출국 수속 및 액체류·기념품 무게를 체크하세요.'
      ];
    } else if (text.includes('마사지') && text.includes('픽업')) {
      placeIds = existingPlaces(['new_world', 'ocean_spa', 'seoul_spa'], familyData);
      checklistTips = [
        '픽업 차량 탑승 전 체크아웃 객실 내 충전기·수영복·여권 잔류 여부를 확인하세요.',
        '스파 샵에 캐리어를 맡긴 뒤 킹콩마트 쇼핑과 저녁 식사를 편하게 즐기면 됩니다.'
      ];
    } else {
      placeIds = existingPlaces(['lunasol', 'new_world'], familyData);
      checklistTips = [
        '대가족 10인 이동은 그랩 7인승 2대(또는 사전 예약 차량)로 나누어 탑승하면 안전합니다.',
        '기사님 보여주기 카드를 열어 베트남어 숙소 주소를 그대로 보여주세요.'
      ];
    }
  } else if (template === 'stay') {
    guideTab = 'accom';
    guideLabel = '숙소 가이드 전체 보기';
    phraseCat = 'taxi';
    if (text.includes('아라')) {
      accomId = 'ara';
      placeIds = existingPlaces(['ara_hotel'], familyData);
    } else if (text.includes('루나')) {
      accomId = 'lunasol';
      placeIds = existingPlaces(['lunasol'], familyData);
      heroImg = './assets/sunset_main_map.jpg';
    } else if (text.includes('뉴월드') || text.includes('풀빌라') || text.includes('리조트') || text.includes('조식')) {
      accomId = 'newworld';
      placeIds = existingPlaces(['new_world'], familyData);
      heroImg = './assets/resort_khem.jpg';
    }
    checklistTips = [
      '어르신 동반 시 욕실 미끄럼 방지 패드·추가 수건·조명 상태를 체크인 직후 점검하세요.',
      '양치와 음용은 반드시 제공되는 생수(병물)만 사용하세요.',
      '체크아웃 후에도 리조트 짐 보관 및 공용 수영장 이용 가능 여부를 활용해 여유롭게 이동하세요.'
    ];
  } else if (template === 'meal') {
    guideTab = 'dining';
    guideLabel = '맛집·메뉴선택 탭';
    phraseCat = 'restaurant';
    if (text.includes('오케이비스트로') || text.includes('나항센') || text.includes('껌디디')) {
      placeIds = existingPlaces(['okei_bistro', 'nahang_sen', 'com_di_di'], familyData);
    } else if (text.includes('GÓC VIỆT') || text.includes('야시장') || text.includes('키스바자르')) {
      placeIds = existingPlaces(['goc_viet', 'yummy_sunset', 'mai_huong_sunset', 'thuan_kieu'], familyData);
      heroImg = './assets/sunset_main_map.jpg';
    } else if (text.includes('롯데리아') || text.includes('선 번즈') || text.includes('슬라이스')) {
      placeIds = existingPlaces(['hon_thom'], familyData);
      heroImg = './assets/hon_thom_map.jpg';
      checklistTips = [
        '워터파크 내에서는 간편식으로 빠르게 체력을 보충하고 생수를 수시로 마시세요.',
        '어르신은 시원한 실내 카페·식당(쌀국수/볶음밥 대안)으로 휴식을 겸해 이동하세요.'
      ];
    } else if (text.includes('씨엘로') || text.includes('라페스타')) {
      placeIds = existingPlaces(['cielo'], familyData);
      heroImg = './assets/sunset_main_map.jpg';
      checklistTips = [
        '노쇼 마감 전 여유 있게 도착해 발코니 명당 좌석을 안내받으세요.',
        '심포니 오브 더 씨 해상쇼 관람 시 10인 좌석 시야와 아이들 안전을 미리 살피세요.'
      ];
    } else if (text.includes('메오키친')) {
      placeIds = existingPlaces(['meo_kitchen'], familyData);
      checklistTips = [
        '피크 타임 대기 방지를 위해 이른 저녁 방문을 권장합니다.',
        '주문 시 "고수 빼기·안 맵게" 회화 카드를 보여주면 온 가족 입맛에 맞출 수 있습니다.'
      ];
    } else if (text.includes('사이공하우스')) {
      placeIds = existingPlaces(['saigon_house', 'com_tho'], familyData);
      heroImg = './assets/resort_khem.jpg';
    } else if (text.includes('껌또따이깜')) {
      placeIds = existingPlaces(['com_tho', 'saigon_house'], familyData);
      heroImg = './assets/resort_khem.jpg';
    } else if (text.includes('조식')) {
      accomId = 'newworld';
      placeIds = existingPlaces(['new_world'], familyData);
      heroImg = './assets/resort_khem.jpg';
      checklistTips = [
        '대가족 10인 동시 착석을 위해 조금 이른 시간대 방문을 추천합니다.',
        '어르신과 아이들이 편하게 드실 수 있는 죽·과일·계란 코너 위주로 즐기세요.'
      ];
    } else if (text.includes('풀사이드바') || (dk === '4' && text.includes('켐비치'))) {
      placeIds = existingPlaces(['new_world', 'com_tho', 'saigon_house'], familyData);
      heroImg = './assets/resort_khem.jpg';
    } else if (text.includes('공항 식사')) {
      placeIds = existingPlaces(['pqc_airport'], familyData);
      checklistTips = [
        '출국 수속과 탑승구 확인을 먼저 마친 뒤 여유 있게 식사하세요.',
        '비행기 탑승 전 아이들과 어르신의 수분 섭취 및 화장실 이용을 챙기세요.'
      ];
    } else if (text.includes('배달')) {
      if (dk === '3') {
        placeIds = existingPlaces(['goc_viet', 'blue_table', 'yummy_sunset'], familyData);
        heroImg = './assets/sunset_main_map.jpg';
      } else {
        placeIds = existingPlaces(['com_tho', 'saigon_house'], familyData);
        heroImg = './assets/resort_khem.jpg';
      }
      checklistTips = [
        '그랩푸드(GrabFood) 주문 시 숙소명·동·호수 및 로비 픽업 메모를 정확히 남겨 주세요.',
        '일회용 수저·젓가락과 물티슈를 함께 준비하면 객실 식사가 훨씬 편합니다.'
      ];
    } else if (dk === '6' && text.includes('점심')) {
      placeIds = existingPlaces(['saigon_house', 'com_tho'], familyData);
      heroImg = './assets/resort_khem.jpg';
    }
    if (!checklistTips.length) {
      checklistTips = [
        '대가족 10인은 식당 입장 전 "10명(어른6·아이4)" 회화 카드를 보여주면 좌석 배정이 빠릅니다.',
        '고수·땅콩·갑각류 알레르기가 있다면 주문 전 미리 전달하세요.'
      ];
    }
  } else if (template === 'voucher') {
    if (kind === 'spa') {
      phraseCat = 'spa';
      if (text.includes('더 노블')) {
        placeIds = existingPlaces(['noble_spa'], familyData);
      } else {
        placeIds = existingPlaces(['ocean_spa', 'seoul_spa'], familyData);
      }
      checklistTips = [
        '방문 시 할인권·바우처·VIP 카드 교환 조건을 리셉션에서 먼저 확인하세요.',
        '부모님과 아이들은 "살살 해주세요" 회화 카드로 강도를 편안하게 조절하세요.',
        '귀국일 스파는 샤워·짐 보관·공항 샌딩 차량 포함 여부를 재확인하세요.'
      ];
    } else {
      showShoppingList = true;
      guideTab = 'shopping';
      guideLabel = '쇼핑·상비약 전체 보기';
      phraseCat = 'restaurant';
      placeIds = existingPlaces(dk === '2' ? ['kingkong_sonasea'] : ['kingkong_mart'], familyData);
      checklistTips = [
        '과일·생수·간식은 정찰제 마트를 이용하면 흥정 없이 안심하고 구매할 수 있습니다.',
        '액체류(소스·젤리·음료)는 반드시 위탁 수하물에 패킹하고 무게 제한을 확인하세요.',
        '보조배터리·여권·귀중품은 기내 가방에 따로 분리해 주세요.'
      ];
    }
  } else {
    // brochure: cablecar / show / activity
    if (text.includes('혼똔섬') || text.includes('아쿠아토피아') || text.includes('썬베드') || text.includes('케이블카')) {
      placeIds = existingPlaces(['hon_thom'], familyData);
      heroImg = './assets/hon_thom_map.jpg';
      guideTab = 'honthom';
      guideLabel = '혼똔섬 가이드 지도 열기';
      checklistTips = [
        '아쿠아토피아 입장 직후 그늘 썬베드 2~3개를 먼저 잡아 온 가족 거점을 확보하세요.',
        '바닥이 매우 뜨거우므로 아쿠아슈즈 착용을 강력 권장합니다.',
        '오후 케이블카 복귀 시각(15:00)을 고려해 14:40 전 물놀이를 마무리하세요.'
      ];
    } else if (text.includes('키스 브릿지')) {
      placeIds = existingPlaces(['kiss_bridge'], familyData);
      heroImg = './assets/sunset_main_map.jpg';
      guideTab = 'sunset';
      guideLabel = '선셋타운 가이드 열기';
      checklistTips = [
        '석양 시간대에 역광·노을 인생샷을 남기기 좋으며 당일 티켓 무료 입장을 확인하세요.',
        '바람이 불거나 계단 구간이 있을 수 있어 어르신 발걸음을 천천히 맞춰 이동하세요.'
      ];
    } else if (text.includes('버기투어')) {
      showBuggyContacts = true;
      heroImg = './assets/sunset_main_map.jpg';
      guideTab = 'sunset';
      guideLabel = '선셋타운 지도 열기';
      phraseCat = 'taxi';
      checklistTips = [
        '사전 예약한 기사님 카카오톡으로 탑승 위치·시간·10인 구성을 다시 확인하세요.',
        '노을 포토존마다 가족 단체 사진을 남기되 하차 시 소지품을 챙기세요.'
      ];
    } else if (text.includes('불꽃놀이') || text.includes('심포니') || text.includes('키스 오브 더 씨')) {
      placeIds = existingPlaces(text.includes('씨엘로') ? ['cielo'] : ['kiss_show'], familyData);
      heroImg = './assets/sunset_main_map.jpg';
      guideTab = 'sunset';
      guideLabel = '선셋타운 공연·지도 보기';
      checklistTips = [
        '야간 공연은 화요일 본공연 휴무 등 요일별 운영 일정을 확인하세요.',
        '아이들·부모님 컨디션에 따라 발코니 감상 또는 조기 복귀를 유연하게 선택하세요.'
      ];
    } else if (text.includes('침향')) {
      placeIds = existingPlaces(['agarwood_village'], familyData);
      guideTab = 'planner';
      guideLabel = '2일차 동선 보기';
      checklistTips = [
        '수오이론 권역의 산책·시음 코스로 더운 시간대에는 그늘 위주로 천천히 관람하세요.',
        '벌꿀농장과 차로 가까워 4시간 렌트카 동선에 자연스럽게 연결됩니다.'
      ];
    } else if (text.includes('벌꿀')) {
      placeIds = existingPlaces(['bee_farm'], familyData);
      guideTab = 'planner';
      guideLabel = '2일차 동선 보기';
      checklistTips = [
        '아이들에게는 살아있는 벌통·여왕벌 관찰 체험이 흥미롭습니다(벌 자극 주의).',
        '꿀 병 구매 시 위탁 수하물 파손 방지를 위해 완충 포장을 요청하세요.'
      ];
    } else if (text.includes('야시장') || text.includes('키스 바자르')) {
      placeIds = existingPlaces(['yummy_sunset', 'mai_huong_sunset', 'goc_viet'], familyData);
      heroImg = './assets/sunset_main_map.jpg';
      guideTab = 'sunset';
      guideLabel = '선셋타운 야시장 지도';
      phraseCat = 'restaurant';
      checklistTips = [
        '인파가 많으므로 아이들과 어르신의 이동 동선을 맞춰 천천히 둘러보세요.',
        '소지품(가방·휴대폰)을 앞으로 메고 가벼운 간식은 소액권 동화로 결제하면 편리합니다.'
      ];
    }
  }

  return {
    template,
    meta: CARD_TEMPLATE_META[template] || CARD_TEMPLATE_META.brochure,
    dayKey: dk,
    item,
    placeIds,
    accomId,
    vehicleIndices,
    guideTab,
    guideLabel,
    heroImg,
    phraseCat,
    showShoppingList,
    showBuggyContacts,
    checklistTips
  };
}

export function buildPlaceDetailSpec(place, dayKey = '0') {
  const cat = String(place?.cat || '장소');
  const isFood = cat === '식당' || cat === '카페' || cat === '카페·디저트' || (Array.isArray(place?.menus) && place.menus.length > 0);
  const isStay = cat === '숙소';
  const isSpaOrShop = cat === '스파' || cat === '쇼핑' || cat === '마트';
  const template = isFood ? 'meal' : (isStay ? 'stay' : (isSpaOrShop ? 'voucher' : 'brochure'));
  const dk = Number(dayKey) >= 1 && Number(dayKey) <= 6 ? String(dayKey) : '0';

  return {
    template,
    meta: CARD_TEMPLATE_META[template] || CARD_TEMPLATE_META.brochure,
    dayKey: dk,
    item: {
      kind: isFood ? 'meal' : (isStay ? 'stay' : 'activity'),
      time: place?.hours || '현지 확인',
      title: place?.name || '장소 상세',
      sub: place?.region ? `${place.region} · ${cat}` : cat
    },
    placeIds: place?.id ? [place.id] : [],
    accomId: null,
    vehicleIndices: [],
    guideTab: isFood ? 'dining' : (dk !== '0' ? 'planner' : null),
    guideLabel: isFood ? '맛집·메뉴선택 탭' : (dk !== '0' ? `${dk}일차 지도 플래너` : ''),
    heroImg: dk !== '0' ? `./assets/map_day${dk}.jpg` : './assets/banner.jpg',
    phraseCat: isFood ? 'restaurant' : (cat === '스파' ? 'spa' : 'taxi'),
    showShoppingList: false,
    showBuggyContacts: false,
    checklistTips: place?.tip ? [place.tip] : ['구글맵 열기 및 기사님 보여주기 카드를 활용해 안전하게 이동하세요.']
  };
}
