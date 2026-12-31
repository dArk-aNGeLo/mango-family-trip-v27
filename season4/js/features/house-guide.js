/**
 * Unified accommodation house guide UI (Luna Sol, New World, and future stays):
 * - Feature/structure cards (5 static tones: warn/cool/emerald/info/amber)
 * - Rules, alerts, generic infoPanels (or legacy housekeeping + linenCare)
 * - Independent per-stay 5-step interactive checklist persisted per device
 * - Expandable offline manual viewer with prominent Korean 2x diagrams + reference originals lightbox
 * - Optional safe external official links
 * Zero innerHTML, zero inline style="", zero sensitive PII/budget leaks.
 */

import { el, clear, safeUrl } from '../core/dom.js';
import { openModal } from './ui-helpers.js';

const DEFAULT_STORAGE_KEY = 'mango_s4_lunasol_checkout_v1';

const CARD_TONE_CLASSES = {
  warn: {
    wrap: 'bg-rose-50/70 border-rose-200',
    badge: 'text-rose-800',
    summary: 'text-rose-900',
    note: 'border-rose-200 text-rose-800'
  },
  cool: {
    wrap: 'bg-sky-50/70 border-sky-200',
    badge: 'text-sky-800',
    summary: 'text-sky-900',
    note: 'border-sky-200 text-sky-900'
  },
  emerald: {
    wrap: 'bg-emerald-50/70 border-emerald-200',
    badge: 'text-emerald-800',
    summary: 'text-emerald-900',
    note: 'border-emerald-200 text-emerald-900'
  },
  info: {
    wrap: 'bg-ocean-50/70 border-ocean-200',
    badge: 'text-ocean-800',
    summary: 'text-ocean-900',
    note: 'border-ocean-200 text-ocean-900'
  },
  amber: {
    wrap: 'bg-amber-50/70 border-amber-200',
    badge: 'text-amber-900',
    summary: 'text-amber-950',
    note: 'border-amber-200 text-amber-900'
  }
};

const SENIOR_TONE_CLASSES = {
  rose: {
    wrap: 'border-rose-300',
    badge: 'bg-rose-100 text-rose-900',
    btn: 'bg-sunset-700 hover:bg-sunset-800'
  },
  emerald: {
    wrap: 'border-emerald-400',
    badge: 'bg-emerald-100 text-emerald-900',
    btn: 'bg-emerald-700 hover:bg-emerald-800'
  }
};

function loadCheckedMap(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey || DEFAULT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch {
    return {};
  }
}

function saveCheckedMap(storageKey, map) {
  try {
    localStorage.setItem(storageKey || DEFAULT_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

function safeAssetSrc(src) {
  const s = String(src || '');
  return /^\.\/assets\/[a-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(s) ? s : '';
}

export function openHouseGuideLightbox(images, startIdx = 0, modalTitle = '🖼️ 숙소 공식 안내') {
  const list = Array.isArray(images) ? images.filter(img => safeAssetSrc(img?.src)) : [];
  if (!list.length) return;

  let activeIdx = Math.max(0, Math.min(startIdx, list.length - 1));
  let closeFn = null;

  const tabsWrap = el('div', { className: 'flex flex-wrap gap-1.5 px-4 py-2.5 bg-slate-50 border-b border-slate-200' });
  const imgWrap = el('div', { className: 'flex-1 overflow-auto bg-slate-100 p-2 sm:p-4 flex items-start justify-center' });
  const captionEl = el('div', { className: 'px-4 py-2 text-xs text-slate-600 bg-white border-t border-slate-200 text-center break-keep' });

  const renderActive = () => {
    clear(tabsWrap);
    clear(imgWrap);
    list.forEach((img, idx) => {
      tabsWrap.appendChild(el('button', {
        type: 'button',
        dataset: { hgTabIdx: String(idx) },
        className: `px-3 py-2 rounded-xl text-xs font-extrabold min-h-[40px] transition ${idx === activeIdx ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'}`,
        text: img.label || `안내 ${idx + 1}`,
        onClick: () => {
          activeIdx = idx;
          renderActive();
        }
      }));
    });
    const cur = list[activeIdx];
    imgWrap.appendChild(el('img', {
      src: safeAssetSrc(cur.src),
      alt: cur.alt || cur.label || '숙소 공식 안내 이미지',
      className: 'w-full h-auto max-w-3xl rounded-xl border border-slate-200 bg-white block'
    }));
    captionEl.textContent = cur.alt || cur.label || '';
  };

  const modalCard = el('div', {
    className: 'w-full max-w-3xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col'
  }, [
    el('div', { className: 'flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-white shrink-0' }, [
      el('h3', { className: 'text-sm sm:text-base font-extrabold text-slate-900 truncate', text: modalTitle || '🖼️ 숙소 공식 안내' }),
      el('button', {
        type: 'button',
        dataset: { hgClose: 'true' },
        className: 'px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-extrabold min-h-[44px] shrink-0',
        text: '닫기',
        onClick: () => closeFn && closeFn()
      })
    ]),
    tabsWrap,
    imgWrap,
    captionEl
  ]);

  renderActive();
  closeFn = openModal('houseGuideImgModal', modalCard);
}

export function buildHouseGuideSection(guide, { isSenior = false } = {}) {
  if (!guide || typeof guide !== 'object') return null;

  const guideId = String(guide.id || '');
  const storageKey = String(guide.storageKey || DEFAULT_STORAGE_KEY);
  const modalTitle = String(guide.modalTitle || (guide.title ? `🖼️ ${guide.title}` : '🖼️ 숙소 공식 안내'));
  const badgeLabel = String(guide.badgeLabel || '공식 객실 안내 한글 정리');
  const rulesTitle = String(guide.rulesTitle || '⚠️ 객실 이용 규정 & 화재경보 주의');
  const checklistTitle = String(guide.checklistTitle || '🔑 체크아웃 5단계 점검');

  const titleCls = isSenior ? 'text-lg sm:text-xl' : 'text-sm sm:text-base';
  const bodyCls = isSenior ? 'text-base' : 'text-xs sm:text-sm';
  const smallCls = isSenior ? 'text-sm' : 'text-xs';

  const appliances = Array.isArray(guide.appliances) ? guide.appliances : [];
  const rules = Array.isArray(guide.rules) ? guide.rules : [];
  const checkoutSteps = Array.isArray(guide.checkoutSteps) ? guide.checkoutSteps : [];
  const infoPanels = Array.isArray(guide.infoPanels) ? guide.infoPanels : [];
  const hk = guide.housekeeping || null;
  const linen = guide.linenCare || null;
  const images = Array.isArray(guide.images) ? guide.images.filter(img => safeAssetSrc(img?.src)) : [];
  const officialLinks = Array.isArray(guide.officialLinks)
    ? guide.officialLinks.filter(lk => lk && lk.label && safeUrl(lk.url) !== '#')
    : [];

  // Interactive 5-step checklist (independently persisted per stay per device)
  const checkedMap = loadCheckedMap(storageKey);
  const progressBadge = el('span', {
    className: 'px-2.5 py-1 rounded-full bg-white border border-slate-300 text-xs font-extrabold text-slate-800 tabular-nums shrink-0'
  });
  const updateProgress = () => {
    const done = checkoutSteps.filter((_, i) => Boolean(checkedMap[String(i)])).length;
    progressBadge.textContent = `${done}/${checkoutSteps.length} 완료`;
    progressBadge.className = done === checkoutSteps.length && checkoutSteps.length > 0
      ? 'px-2.5 py-1 rounded-full bg-emerald-600 text-white text-xs font-extrabold tabular-nums shrink-0'
      : 'px-2.5 py-1 rounded-full bg-white border border-slate-300 text-xs font-extrabold text-slate-800 tabular-nums shrink-0';
  };
  updateProgress();

  const checklistWrap = checkoutSteps.length
    ? el('div', { className: 'rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2' }, [
        el('div', { className: 'flex flex-wrap items-center justify-between gap-2' }, [
          el('div', {}, [
            el('div', { className: `${isSenior ? 'text-base' : 'text-xs sm:text-sm'} font-extrabold text-slate-900`, text: checklistTitle }),
            guide.checkoutTime ? el('div', { className: `${smallCls} text-slate-600 mt-0.5 break-keep`, text: guide.checkoutTime }) : null
          ]),
          progressBadge
        ]),
        el('div', { className: 'space-y-1.5 pt-0.5' },
          checkoutSteps.map((stepText, idx) => {
            const key = String(idx);
            const checkbox = el('input', {
              type: 'checkbox',
              checked: Boolean(checkedMap[key]),
              dataset: { checkoutStep: key },
              className: 'w-5 h-5 accent-ocean-700 shrink-0 rounded cursor-pointer'
            });
            const labelText = el('span', {
              className: `${bodyCls} font-semibold break-keep ${checkedMap[key] ? 'line-through text-slate-400' : 'text-slate-800'}`,
              text: `${idx + 1}. ${stepText}`
            });
            checkbox.addEventListener('change', () => {
              checkedMap[key] = checkbox.checked;
              saveCheckedMap(storageKey, checkedMap);
              labelText.className = `${bodyCls} font-semibold break-keep ${checkbox.checked ? 'line-through text-slate-400' : 'text-slate-800'}`;
              updateProgress();
            });
            return el('label', {
              className: 'flex items-center gap-3 p-2.5 rounded-xl bg-white border border-slate-200 hover:border-ocean-300 cursor-pointer min-h-[44px] transition'
            }, [checkbox, labelText]);
          })
        )
      ])
    : null;

  // Expandable offline images section (collapsed by default)
  let imagesDetails = null;
  if (images.length) {
    const indexed = images.map((img, idx) => ({ img, idx }));
    const markedPrimary = indexed.filter(x => Boolean(x.img.primary));
    const primaryItems = markedPrimary.length ? markedPrimary : [indexed[0]];
    const primaryIdxSet = new Set(primaryItems.map(x => x.idx));
    const refItems = indexed.filter(x => !primaryIdxSet.has(x.idx));

    const summaryLabel = String(
      guide.galleryLabel || `🖼️ 한글 통합 매뉴얼 & 원본 안내 보기 (${images.length}장 · 오프라인)`
    );
    const primaryGridCls = primaryItems.length >= 2
      ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
      : 'grid grid-cols-1 gap-2.5';
    const refGridCls = refItems.length >= 3
      ? 'grid grid-cols-2 sm:grid-cols-3 gap-2'
      : 'grid grid-cols-1 sm:grid-cols-2 gap-2';

    imagesDetails = el('details', {
      className: 'rounded-xl border border-slate-200 bg-slate-50 overflow-hidden',
      dataset: { houseGuideImages: 'true', houseGuideId: guideId }
    }, [
      el('summary', {
        className: `px-3.5 py-3 font-extrabold text-slate-900 bg-white hover:bg-slate-50 cursor-pointer select-none min-h-[44px] flex items-center justify-between gap-2 ${isSenior ? 'text-base' : 'text-xs sm:text-sm'}`
      }, [
        el('span', { className: 'break-keep', text: summaryLabel }),
        el('span', { className: 'text-slate-500 text-xs shrink-0', text: '펼치기 ▾' })
      ]),
      el('div', { className: 'p-3 space-y-2.5 border-t border-slate-200' }, [
        el('div', { className: primaryGridCls },
          primaryItems.map(({ img, idx }) => el('button', {
            type: 'button',
            className: 'w-full text-left rounded-xl overflow-hidden border border-slate-200 bg-white hover:border-ocean-400 transition block',
            onClick: () => openHouseGuideLightbox(images, idx, modalTitle)
          }, [
            el('img', {
              src: safeAssetSrc(img.src),
              alt: img.alt || img.label || '한글 통합 도식',
              className: 'w-full h-auto block'
            }),
            el('div', { className: 'px-3 py-2 flex items-center justify-between gap-2 bg-slate-900 text-white text-xs font-extrabold' }, [
              el('span', { className: 'truncate', text: img.label || `한글 안내 ${idx + 1}` }),
              el('span', { className: 'shrink-0', text: '크게 보기 ↗' })
            ])
          ]))
        ),
        refItems.length ? el('div', { className: 'space-y-1.5 pt-1 border-t border-slate-200' }, [
          el('div', { className: 'text-[11px] font-bold text-slate-600', text: '참고 원본 이미지 (눌러서 크게 보기)' }),
          el('div', { className: refGridCls },
            refItems.map(({ img, idx }) => el('button', {
              type: 'button',
              className: 'w-full text-left rounded-xl overflow-hidden border border-slate-200 bg-white hover:border-ocean-400 transition block',
              onClick: () => openHouseGuideLightbox(images, idx, modalTitle)
            }, [
              el('img', {
                src: safeAssetSrc(img.src),
                alt: img.alt || img.label || '원본 참고 이미지',
                className: 'w-full h-auto block'
              }),
              el('div', { className: 'px-2.5 py-1.5 flex items-center justify-between gap-1 bg-slate-800 text-white text-[11px] font-bold' }, [
                el('span', { className: 'truncate', text: img.label || `원본 ${idx + 1}` }),
                el('span', { className: 'shrink-0', text: '확대 ↗' })
              ])
            ]))
          )
        ]) : null
      ])
    ]);
  }

  // Bottom 2-col info row: generic infoPanels OR legacy housekeeping/linenCare
  const infoRowEl = infoPanels.length
    ? el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' },
        infoPanels.map(panel => el('div', { className: 'rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5' }, [
          el('div', { className: `${smallCls} font-extrabold text-slate-900`, text: panel.title || '' }),
          Array.isArray(panel.items) && panel.items.length ? el('ul', { className: `${smallCls} space-y-1 text-slate-700 list-disc pl-4` },
            panel.items.map(it => el('li', { className: 'break-keep', text: it }))
          ) : null
        ]))
      )
    : ((hk || linen) ? el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' }, [
        hk ? el('div', { className: 'rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1' }, [
          el('div', { className: `${smallCls} font-extrabold text-slate-900`, text: '🧹 하우스키핑 · 고객지원' }),
          hk.cycle ? el('div', { className: `${smallCls} font-bold text-ocean-900`, text: hk.cycle }) : null,
          el('div', { className: `${smallCls} text-slate-700`, text: `지원 ${hk.supportHours || ''} · 청소 ${hk.cleaningCutoff || ''}` }),
          hk.notice ? el('div', { className: 'text-[11px] font-semibold text-slate-600 break-keep', text: hk.notice }) : null
        ]) : null,
        linen ? el('div', { className: 'rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5' }, [
          el('div', { className: `${smallCls} font-extrabold text-slate-900`, text: '🧺 린넨 · 수건 오염 주의' }),
          Array.isArray(linen.avoid) && linen.avoid.length ? el('div', {
            className: 'text-[11px] font-semibold text-slate-700 break-keep',
            text: `금지: ${linen.avoid.join(' · ')}`
          }) : null,
          Array.isArray(linen.fees) && linen.fees.length ? el('div', { className: 'space-y-1 pt-0.5' },
            linen.fees.map(f => el('div', { className: 'flex items-center justify-between gap-2 text-[11px] border-t border-slate-200 pt-1' }, [
              el('span', { className: 'text-slate-700 break-keep', text: f.item }),
              el('span', { className: 'font-extrabold text-slate-900 tabular-nums shrink-0', text: f.fee })
            ]))
          ) : null
        ]) : null
      ]) : null);

  const linksRowEl = officialLinks.length
    ? el('div', { className: 'flex flex-wrap gap-2 pt-0.5' },
        officialLinks.map(lk => el('a', {
          href: safeUrl(lk.url),
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] font-bold text-ocean-900 min-h-[36px] transition',
          text: `🔗 ${lk.label} ↗`
        }))
      )
    : null;

  return el('div', {
    className: 'rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3',
    dataset: { houseGuideSection: 'true', houseGuideId: guideId }
  }, [
    el('div', { className: 'space-y-1' }, [
      el('div', { className: 'inline-block px-2.5 py-0.5 rounded-full bg-ocean-50 text-ocean-900 border border-ocean-200 text-[11px] font-extrabold', text: badgeLabel }),
      el('h4', { className: `${titleCls} font-black text-slate-900 break-keep`, text: `🏡 ${guide.title || '객실 구조 · 가전 · 이용수칙'}` }),
      guide.summary ? el('p', { className: `${smallCls} text-slate-600 leading-relaxed break-keep`, text: guide.summary }) : null
    ]),

    // Feature / Appliance 2-col grid (static tone palette)
    appliances.length ? el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' },
      appliances.map(app => {
        const t = CARD_TONE_CLASSES[app.tone] || CARD_TONE_CLASSES.cool;
        return el('div', { className: `rounded-xl p-3 space-y-1.5 border ${t.wrap}` }, [
          el('div', { className: `text-[11px] font-extrabold ${t.badge}`, text: app.badge || '' }),
          el('div', { className: `${isSenior ? 'text-lg' : 'text-sm'} font-black text-slate-900 break-keep`, text: app.name || '' }),
          app.summary ? el('div', { className: `${smallCls} font-bold ${t.summary} break-keep`, text: app.summary }) : null,
          Array.isArray(app.steps) && app.steps.length ? el('ul', { className: `${smallCls} space-y-1 text-slate-800 list-disc pl-4 pt-0.5` },
            app.steps.map(st => el('li', { className: 'break-keep', text: st }))
          ) : null,
          app.note ? el('div', { className: `text-[11px] font-semibold pt-1 border-t ${t.note} break-keep`, text: `※ ${app.note}` }) : null
        ]);
      })
    ) : null,

    // Rules & penalties
    rules.length ? el('div', { className: 'rounded-xl bg-amber-50/70 border border-amber-200 p-3 space-y-1.5' }, [
      el('div', { className: `${isSenior ? 'text-base' : 'text-xs sm:text-sm'} font-extrabold text-amber-950`, text: rulesTitle }),
      el('ul', { className: `${smallCls} space-y-1 text-slate-800 list-disc pl-4` },
        rules.map(r => el('li', { className: 'break-keep', text: r }))
      ),
      guide.fireAlarmPenalty ? el('div', {
        className: `${smallCls} font-extrabold text-rose-800 bg-white border border-rose-200 rounded-lg px-2.5 py-2 break-keep`,
        text: `🚨 ${guide.fireAlarmPenalty}`
      }) : null
    ]) : null,

    infoRowEl,
    checklistWrap,
    imagesDetails,
    linksRowEl
  ]);
}

export function buildSeniorHouseGuideCard(guide) {
  if (!guide || typeof guide !== 'object') return null;
  const highlights = Array.isArray(guide.seniorHighlights) ? guide.seniorHighlights : [];
  const images = Array.isArray(guide.images) ? guide.images.filter(img => safeAssetSrc(img?.src)) : [];
  const tone = SENIOR_TONE_CLASSES[guide.seniorTone] || SENIOR_TONE_CLASSES.rose;
  const title = String(guide.seniorTitle || '🔌 숙소 객실 필수 안내');
  const badge = String(guide.seniorBadge || '숙소 안내');
  const btnText = String(guide.seniorButtonText || '🖼️ 한글 그림 매뉴얼 & 원본 사진 크게 보기');
  const modalTitle = String(guide.modalTitle || title);

  return el('div', {
    className: `bg-white rounded-3xl p-5 border-2 shadow-sm space-y-3 ${tone.wrap}`,
    dataset: { seniorHouseGuide: 'true', houseGuideId: String(guide.id || '') }
  }, [
    el('div', { className: 'flex items-center justify-between gap-2' }, [
      el('h3', { className: 'text-xl font-black text-slate-900 break-keep', text: title }),
      el('span', { className: `px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0 ${tone.badge}`, text: badge })
    ]),
    highlights.length ? el('ul', { className: 'space-y-2 text-base sm:text-lg font-bold text-slate-900 leading-snug' },
      highlights.map(line => el('li', { className: 'p-2.5 rounded-2xl bg-slate-50 border border-slate-200 break-keep', text: line }))
    ) : null,
    images.length ? el('button', {
      type: 'button',
      className: `w-full py-3.5 px-4 rounded-2xl text-white text-base sm:text-lg font-extrabold min-h-[54px] shadow-sm transition ${tone.btn}`,
      text: btnText,
      onClick: () => openHouseGuideLightbox(images, 0, modalTitle)
    }) : null
  ]);
}
