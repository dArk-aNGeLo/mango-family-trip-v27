/**
 * Offline Vietnamese phrasebook data tailored for a 3-generation 10-person Phu Quoc family trip.
 * Pure static linguistic phrases (zero PII, zero booking codes, zero prices).
 */

export const PHRASE_CATEGORIES = Object.freeze([
  { id: 'restaurant', label: '🍽️ 식당·주문' },
  { id: 'spa', label: '💆 마사지·스파' },
  { id: 'pharmacy', label: '💊 약국·병원' },
  { id: 'taxi', label: '🚖 택시·숙소' },
  { id: 'allergy', label: '⚠️ 알레르기·긴급' }
]);

export const VIET_PHRASES = Object.freeze([
  // 식당·주문
  { id: 'r1', cat: 'restaurant', ko: '10명입니다 (어른 6명, 아이 4명)', vi: 'Gia đình tôi có 10 người (6 người lớn, 4 trẻ em).', pron: '자 딘 또이 꺼 므어이 응어이', note: '인원 입장 시 보여주기' },
  { id: 'r2', cat: 'restaurant', ko: '고수는 빼주세요', vi: 'Không cho rau mùi nhé!', pron: '콩 쩌 라우 무이 네!', note: '쌀국수·반쎄오 필수 문장' },
  { id: 'r3', cat: 'restaurant', ko: '아이들이 먹을 거라 안 맵게 해주세요', vi: 'Làm không cay cho trẻ em nhé!', pron: '람 콩 까이 쩌 째 엠 네!', note: '매운 고추·소스 제외 요청' },
  { id: 'r4', cat: 'restaurant', ko: '얼음은 따로 주세요', vi: 'Cho đá riêng nhé!', pron: '쩌 다 리응 네!', note: '음료는 미온수/얼음 분리' },
  { id: 'r5', cat: 'restaurant', ko: '생수(병물) 주세요', vi: 'Cho tôi nước suối đóng chai nhé.', pron: '쩌 또이 느억 쑤오이 동 짜이 네', note: '어르신·아이 음용수' },
  { id: 'r6', cat: 'restaurant', ko: '계산서 주세요', vi: 'Tính tiền giúp tôi nhé!', pron: '띤 띠엔 줍 또이 네!', note: '카드 결제 시 "Trả thẻ" 추가' },
  { id: 'r7', cat: 'restaurant', ko: '남은 음식 포장해 주세요', vi: 'Gói mang về giúp tôi nhé.', pron: '고이 망 베 줍 또이 네', note: '숙소에서 야식으로 활용' },
  { id: 'r8', cat: 'restaurant', ko: '정말 맛있었어요, 감사합니다!', vi: 'Rất ngon! Cảm ơn nhiều!', pron: '럿 응온! 깜 언 니에우!', note: '식사 후 감사 인사' },

  // 마사지·스파
  { id: 's1', cat: 'spa', ko: '살살(부드럽게) 해주세요', vi: 'Làm nhẹ tay giúp tôi nhé.', pron: '람 네 따이 줍 또이 네', note: '부모님·아이 추천 강도' },
  { id: 's2', cat: 'spa', ko: '조금 더 세게 해주세요', vi: 'Làm mạnh hơn một chút nhé.', pron: '람 마인 헌 못 쭛 네', note: '어른 마사지 강도 조절' },
  { id: 's3', cat: 'spa', ko: '어깨/다리 쪽을 집중해 주세요', vi: 'Tập trung vào vai / chân giúp tôi.', pron: '떱 쭝 바오 바이 / 쩐 줍 또이', note: '부위 가리키며 사용' },
  { id: 's4', cat: 'spa', ko: '에어컨을 조금 줄여주세요', vi: 'Giảm điều hòa giúp tôi một chút nhé.', pron: '잠 디에우 호아 줍 또이 못 쭛 네', note: '실내가 추울 때' },
  { id: 's5', cat: 'spa', ko: '짐 보관과 샤워 가능한가요?', vi: 'Có thể gửi hành lý và tắm ở đây không?', pron: '꺼 테 그이 하인 리 바 땀 어 더이 콩?', note: '마지막 날 공항 이동 전' },

  // 약국·병원
  { id: 'p1', cat: 'pharmacy', ko: '아이가 열이 나요 (해열제 주세요)', vi: 'Bé bị sốt. Cho tôi thuốc hạ sốt nhé.', pron: '베 비 솟. 쩌 또이 투옥 하 솟 네', note: 'Hapacol / Panadol 참고' },
  { id: 'p2', cat: 'pharmacy', ko: '배탈·설사가 났어요', vi: 'Tôi bị đau bụng và tiêu chảy.', pron: '또이 비 다우 붕 바 띠에우 짜이', note: 'Smecta / Lacteik 참고' },
  { id: 'p3', cat: 'pharmacy', ko: '모기기피제·모기 물린 약 주세요', vi: 'Cho tôi thuốc xịt muỗi và kem bôi vết muỗi cắn.', pron: '쩌 또이 투옥 씻 무오이 바 켐 보이', note: 'Remos 등 현지 구매' },
  { id: 'p4', cat: 'pharmacy', ko: '멀미약 주세요', vi: 'Cho tôi thuốc chống say xe / say tàu.', pron: '쩌 또이 투옥 쫑 싸이 쎄', note: '렌트카·케이블카 대비' },
  { id: 'p5', cat: 'pharmacy', ko: '소독약과 방수 밴드 주세요', vi: 'Cho tôi nước sát trùng và băng cá nhân chống nước.', pron: '쩌 또이 느억 삿 쭝 바 방 까 년', note: '물놀이 상처 대비' },

  // 택시·숙소
  { id: 't1', cat: 'taxi', ko: '에어컨을 켜주세요', vi: 'Bật điều hòa giúp tôi nhé.', pron: '벗 디에우 호아 줍 또이 네', note: '그랩·승합차 탑승 직후' },
  { id: 't2', cat: 'taxi', ko: '트렁크 좀 열어주세요', vi: 'Mở cốp xe giúp tôi nhé.', pron: '머 꼽 쎄 줍 또이 네', note: '캐리어 실을 때' },
  { id: 't3', cat: 'taxi', ko: '여기서 내려주세요', vi: 'Cho tôi xuống ở đây nhé. Cảm ơn!', pron: '쩌 또이 쑤옹 어 더이 네', note: '목적지 도착 시' },
  { id: 't4', cat: 'taxi', ko: '체크인 전 짐 보관 부탁드려요', vi: 'Cho gia đình tôi gửi hành lý trước khi nhận phòng.', pron: '쩌 자 딘 또이 그이 하인 리', note: '뉴월드·루나솔 도착 시' },
  { id: 't5', cat: 'taxi', ko: '욕실 미끄럼방지 매트와 추가 수건 부탁드려요', vi: 'Cho tôi thêm thảm chống trượt phòng tắm và khăn tắm nhé.', pron: '쩌 또이 템 탐 쫑 쯔엇 퐁 땀', note: '어르신 안전 요청' },

  // 알레르기·긴급
  { id: 'a1', cat: 'allergy', ko: '갑각류(새우·게) 알레르기가 있어요', vi: 'Tôi bị dị ứng hải sản (tôm, cua). Không cho vào món ăn nhé!', pron: '또이 비 지 응 하이 산 (똔, 꾸아)', note: '주문 전 꼭 보여주기' },
  { id: 'a2', cat: 'allergy', ko: '땅콩·견과류 빼주세요', vi: 'Không cho đậu phộng (lạc) nhé. Bị dị ứng.', pron: '콩 쩌 더우 퐁 네. 비 지 응', note: '베트남 요리 고명 주의' },
  { id: 'a3', cat: 'allergy', ko: '근처 병원이나 약국이 어디인가요?', vi: 'Bệnh viện hoặc nhà thuốc gần nhất ở đâu ạ?', pron: '베인 비엔 호악 냐 투옥 건 녓 어 더우 아?', note: '응급 상황 시 주변 문의' }
]);
