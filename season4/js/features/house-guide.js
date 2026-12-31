/**
 * Luna Sol / accommodation house guide UI (appliances, rules, interactive 5-step checkout checklist,
 * expandable offline manual viewer with Korean visual manual + original English photos lightbox).
 * Zero innerHTML, zero inline style="", zero sensitive PII/budget leaks.
 */

import { el, clear } from '../core/dom.js';
import { openModal } from './ui-helpers.js';

const CHECKOUT_STORAGE_KEY = 'mango_s4_lunasol_checkout_v1';

function loadCheckedMap() {
  try {
    const raw = localStorage.getItem(CHECKOUT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch {
    return {};
  }
}

function saveCheckedMap(map) {
  try {
    localStorage.setItem(CHECKOUT_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

function safeAssetSrc(src) {
  const s = String(src || '');
  return /^\.\/assets\/[a-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(s) ? s : '';
}

export function openHouseGuideLightbox(images, startIdx = 0) {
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
      className: 'w-full h-auto max-w-2xl rounded-xl border border-slate-200 bg-white block'
    }));
    captionEl.textContent = cur.alt || cur.label || '';
  };

  const modalCard = el('div', {
    className: 'w-full max-w-3xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col'
  }, [
    el('div', { className: 'flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-white shrink-0' }, [
      el('h3', { className: 'text-sm sm:text-base font-extrabold text-slate-900 truncate', text: '🖼️ 루나 솔 공식 가전·이용수칙 안내' }),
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

  const titleCls = isSenior ? 'text-lg sm:text-xl' : 'text-sm sm:text-base';
  const bodyCls = isSenior ? 'text-base' : 'text-xs sm:text-sm';
  const smallCls = isSenior ? 'text-sm' : 'text-xs';

  const appliances = Array.isArray(guide.appliances) ? guide.appliances : [];
  const rules = Array.isArray(guide.rules) ? guide.rules : [];
  const checkoutSteps = Array.isArray(guide.checkoutSteps) ? guide.checkoutSteps : [];
  const hk = guide.housekeeping || null;
  const linen = guide.linenCare || null;
  const images = Array.isArray(guide.images) ? guide.images.filter(img => safeAssetSrc(img?.src)) : [];

  // Interactive 5-step checkout checklist (persisted per device)
  const checkedMap = loadCheckedMap();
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
            el('div', { className: `${isSenior ? 'text-base' : 'text-xs sm:text-sm'} font-extrabold text-slate-900`, text: '🔑 체크아웃 5단계 점검' }),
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
              saveCheckedMap(checkedMap);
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
    const primaryImg = images[0];
    const refImgs = images.slice(1);
    imagesDetails = el('details', {
      className: 'rounded-xl border border-slate-200 bg-slate-50 overflow-hidden',
      dataset: { houseGuideImages: 'true' }
    }, [
      el('summary', {
        className: `px-3.5 py-3 font-extrabold text-slate-900 bg-white hover:bg-slate-50 cursor-pointer select-none min-h-[44px] flex items-center justify-between gap-2 ${isSenior ? 'text-base' : 'text-xs sm:text-sm'}`
      }, [
        el('span', { className: 'break-keep', text: `🖼️ 한글 통합 매뉴얼 & 원본 영어 안내 보기 (${images.length}장 · 오프라인)` }),
        el('span', { className: 'text-slate-500 text-xs shrink-0', text: '펼치기 ▾' })
      ]),
      el('div', { className: 'p-3 space-y-2.5 border-t border-slate-200' }, [
        el('button', {
          type: 'button',
          className: 'w-full text-left rounded-xl overflow-hidden border border-slate-200 bg-white hover:border-ocean-400 transition block',
          onClick: () => openHouseGuideLightbox(images, 0)
        }, [
          el('img', {
            src: safeAssetSrc(primaryImg.src),
            alt: primaryImg.alt || primaryImg.label,
            className: 'w-full h-auto block'
          }),
          el('div', { className: 'px-3 py-2 flex items-center justify-between gap-2 bg-slate-900 text-white text-xs font-extrabold' }, [
            el('span', { text: primaryImg.label || '한글 통합 매뉴얼' }),
            el('span', { text: '크게 보기 ↗' })
          ])
        ]),
        refImgs.length ? el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2' },
          refImgs.map((img, i) => el('button', {
            type: 'button',
            className: 'w-full text-left rounded-xl overflow-hidden border border-slate-200 bg-white hover:border-ocean-400 transition block',
            onClick: () => openHouseGuideLightbox(images, i + 1)
          }, [
            el('img', {
              src: safeAssetSrc(img.src),
              alt: img.alt || img.label,
              className: 'w-full h-auto block'
            }),
            el('div', { className: 'px-3 py-2 flex items-center justify-between gap-2 bg-slate-800 text-white text-xs font-bold' }, [
              el('span', { text: img.label || `원본 ${i + 1}` }),
              el('span', { text: '확대 ↗' })
            ])
          ]))
        ) : null
      ])
    ]);
  }

  return el('div', {
    className: 'rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3',
    dataset: { houseGuideSection: 'true' }
  }, [
    el('div', { className: 'space-y-1' }, [
      el('div', { className: 'inline-block px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 text-[11px] font-extrabold', text: '공식 객실 안내 한글 정리' }),
      el('h4', { className: `${titleCls} font-black text-slate-900 break-keep`, text: `🔌 ${guide.title || '객실 가전 사용법 & 이용수칙'}` }),
      guide.summary ? el('p', { className: `${smallCls} text-slate-600 leading-relaxed break-keep`, text: guide.summary }) : null
    ]),

    // Appliances 2-col grid
    appliances.length ? el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' },
      appliances.map(app => {
        const isWarn = app.tone === 'warn';
        return el('div', {
          className: `rounded-xl p-3 space-y-1.5 border ${isWarn ? 'bg-rose-50/70 border-rose-200' : 'bg-sky-50/70 border-sky-200'}`
        }, [
          el('div', { className: `text-[11px] font-extrabold ${isWarn ? 'text-rose-800' : 'text-sky-800'}`, text: app.badge || '' }),
          el('div', { className: `${isSenior ? 'text-lg' : 'text-sm'} font-black text-slate-900 break-keep`, text: app.name || '' }),
          app.summary ? el('div', { className: `${smallCls} font-bold ${isWarn ? 'text-rose-900' : 'text-sky-900'} break-keep`, text: app.summary }) : null,
          Array.isArray(app.steps) && app.steps.length ? el('ul', { className: `${smallCls} space-y-1 text-slate-800 list-disc pl-4 pt-0.5` },
            app.steps.map(st => el('li', { className: 'break-keep', text: st }))
          ) : null,
          app.note ? el('div', { className: `text-[11px] font-semibold pt-1 border-t ${isWarn ? 'border-rose-200 text-rose-800' : 'border-sky-200 text-sky-900'} break-keep`, text: `※ ${app.note}` }) : null
        ]);
      })
    ) : null,

    // Rules & penalties
    rules.length ? el('div', { className: 'rounded-xl bg-amber-50/70 border border-amber-200 p-3 space-y-1.5' }, [
      el('div', { className: `${isSenior ? 'text-base' : 'text-xs sm:text-sm'} font-extrabold text-amber-950`, text: '⚠️ 객실 이용 규정 & 화재경보 주의' }),
      el('ul', { className: `${smallCls} space-y-1 text-slate-800 list-disc pl-4` },
        rules.map(r => el('li', { className: 'break-keep', text: r }))
      ),
      guide.fireAlarmPenalty ? el('div', {
        className: `${smallCls} font-extrabold text-rose-800 bg-white border border-rose-200 rounded-lg px-2.5 py-2 break-keep`,
        text: `🚨 ${guide.fireAlarmPenalty}`
      }) : null
    ]) : null,

    // Housekeeping + Linen Care 2-col grid
    (hk || linen) ? el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' }, [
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
    ]) : null,

    checklistWrap,
    imagesDetails
  ]);
}

export function buildSeniorHouseGuideCard(guide) {
  if (!guide || typeof guide !== 'object') return null;
  const highlights = Array.isArray(guide.seniorHighlights) ? guide.seniorHighlights : [];
  const images = Array.isArray(guide.images) ? guide.images.filter(img => safeAssetSrc(img?.src)) : [];

  return el('div', {
    className: 'bg-white rounded-3xl p-5 border-2 border-rose-300 shadow-sm space-y-3',
    dataset: { seniorHouseGuide: 'true' }
  }, [
    el('div', { className: 'flex items-center justify-between gap-2' }, [
      el('h3', { className: 'text-xl font-black text-slate-900 break-keep', text: '🔌 루나 솔 객실 필수 안내' }),
      el('span', { className: 'px-2.5 py-1 rounded-full bg-rose-100 text-rose-900 text-xs font-extrabold shrink-0', text: '2~3일차' })
    ]),
    highlights.length ? el('ul', { className: 'space-y-2 text-base sm:text-lg font-bold text-slate-900 leading-snug' },
      highlights.map(line => el('li', { className: 'p-2.5 rounded-2xl bg-slate-50 border border-slate-200 break-keep', text: line }))
    ) : null,
    images.length ? el('button', {
      type: 'button',
      className: 'w-full py-3.5 px-4 rounded-2xl bg-sunset-700 hover:bg-sunset-800 text-white text-base sm:text-lg font-extrabold min-h-[54px] shadow-sm transition',
      text: '🖼️ 한글 그림 매뉴얼 & 원본 사진 크게 보기',
      onClick: () => openHouseGuideLightbox(images, 0)
    }) : null
  ]);
}
