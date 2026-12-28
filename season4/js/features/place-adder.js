/**
 * Google Maps link paste Place/Restaurant Adder Modal (User Request #5).
 * Users paste a shared Google Maps link (short or full) or raw coordinates,
 * choose day, category, region, short name, and optional hours/note.
 * Immediately adds to DB, assigned day schedule, and dining tab (if 식당/카페).
 */

import { el, clear, parseGoogleMapsUrl } from '../core/dom.js';
import { PLACE_CATEGORIES, PLACE_REGIONS, REGION_DEFAULTS, DAY_OPTIONS } from '../data/public-shell.js';
import { addOrUpdateCustomPlace, deleteCustomPlace, findPlaceAssignedDay, getState } from '../state/store.js';
import { isVaultUnlocked } from '../state/vault-session.js';
import { openModal, showToast } from './ui-helpers.js';

export function openPlaceAdderModal(existingPlace = null, defaultDay = null) {
  if (!isVaultUnlocked()) {
    showToast('장소·일정 편집은 [🔒 총무 예산]에서 관리자 암호 해제 후 가능합니다.');
    return;
  }
  const st = getState();
  const initialDay = existingPlace
    ? findPlaceAssignedDay(existingPlace.id)
    : (defaultDay !== null ? String(defaultDay) : String(st.activeDay || 1));

  let parsedMap = existingPlace?.mapUrl
    ? parseGoogleMapsUrl(existingPlace.mapUrl)
    : { ok: false, kind: 'invalid', url: '', lat: null, lng: null, inferredName: '', inPhuQuoc: false, error: '' };

  if (existingPlace && Number.isFinite(existingPlace.lat) && Number.isFinite(existingPlace.lng)) {
    parsedMap = {
      ...parsedMap,
      ok: true,
      lat: existingPlace.lat,
      lng: existingPlace.lng,
      inPhuQuoc: true
    };
  }

  let closeFn = null;

  const daySel = el('select', {
    id: 'paDaySelect',
    className: 'w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-base font-bold text-slate-900 min-h-[46px]'
  }, DAY_OPTIONS.map(o => el('option', { value: o.value, text: o.label, selected: o.value === initialDay })));

  const catSel = el('select', {
    id: 'paCatSelect',
    className: 'w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-base font-bold text-slate-900 min-h-[46px]'
  }, PLACE_CATEGORIES.map(c => el('option', {
    value: c.value,
    text: c.label,
    selected: c.value === (existingPlace?.cat || '식당')
  })));

  const regionSel = el('select', {
    id: 'paRegionSelect',
    className: 'w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-base font-bold text-slate-900 min-h-[46px]'
  }, PLACE_REGIONS.map(r => el('option', {
    value: r,
    text: r,
    selected: r === (existingPlace?.region || '소나시')
  })));

  const nameInput = el('input', {
    id: 'paNameInput',
    type: 'text',
    value: existingPlace?.name || '',
    placeholder: '예: 껌디디, 망고스무디, 오션카페',
    className: 'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-base font-bold text-slate-900 min-h-[46px]',
    required: true
  });

  const urlInput = el('textarea', {
    id: 'paUrlInput',
    rows: '2',
    placeholder: '구글맵에서 [공유 → 링크 복사]한 주소를 그대로 붙여넣으세요 (예: https://maps.app.goo.gl/...)',
    className: 'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900'
  });
  urlInput.value = existingPlace?.mapUrl || '';

  const parseStatus = el('div', {
    id: 'paParseStatus',
    className: 'rounded-xl px-3 py-2 text-xs font-bold bg-slate-100 text-slate-700'
  });

  const latInput = el('input', {
    id: 'paLatInput',
    type: 'text',
    inputmode: 'decimal',
    value: existingPlace?.lat != null ? String(existingPlace.lat) : '',
    placeholder: '자동 추출(선택)',
    className: 'w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-base text-slate-900 min-h-[44px]'
  });

  const lngInput = el('input', {
    id: 'paLngInput',
    type: 'text',
    inputmode: 'decimal',
    value: existingPlace?.lng != null ? String(existingPlace.lng) : '',
    placeholder: '자동 추출(선택)',
    className: 'w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-base text-slate-900 min-h-[44px]'
  });

  const hoursInput = el('input', {
    id: 'paHoursInput',
    type: 'text',
    value: existingPlace?.hours || '',
    placeholder: '예: 매일 10:00~22:00 (선택)',
    className: 'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900 min-h-[44px]'
  });

  const tipInput = el('input', {
    id: 'paTipInput',
    type: 'text',
    value: existingPlace?.tip || existingPlace?.familyFit || '',
    placeholder: '예: 에어컨 있음, 아기 의자 있음 (선택)',
    className: 'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900 min-h-[44px]'
  });

  function updateParseBadge() {
    const raw = urlInput.value;
    clear(parseStatus);
    if (!raw.trim()) {
      parseStatus.className = 'rounded-xl px-3 py-2 text-xs font-semibold bg-slate-100 text-slate-600';
      parseStatus.textContent = '구글맵 주소 붙여넣기 시 좌표와 장소명을 자동으로 추출합니다.';
      return;
    }
    const res = parseGoogleMapsUrl(raw);
    parsedMap = res;
    if (!res.ok) {
      parseStatus.className = 'rounded-xl px-3 py-2 text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200';
      parseStatus.textContent = '⚠️ ' + res.error;
      return;
    }
    if (res.inferredName && !nameInput.value.trim()) {
      nameInput.value = res.inferredName;
    }
    if (res.lat !== null && res.lng !== null) {
      latInput.value = String(res.lat);
      lngInput.value = String(res.lng);
      const warn = res.inPhuQuoc ? '' : ' (푸꾸옥 범위 밖 좌표 확인 권장)';
      parseStatus.className = res.inPhuQuoc
        ? 'rounded-xl px-3 py-2 text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200'
        : 'rounded-xl px-3 py-2 text-xs font-bold bg-amber-50 text-amber-900 border border-amber-200';
      parseStatus.textContent = `✅ 좌표 자동 추출 완료: ${res.lat}, ${res.lng}${warn}`;
    } else {
      parseStatus.className = 'rounded-xl px-3 py-2 text-xs font-bold bg-sky-50 text-sky-900 border border-sky-200';
      parseStatus.textContent = '✅ 짧은 구글맵 링크 확인! 지도 핀은 선택한 권역 대표 위치에 표시되며, 클릭 시 원본 링크로 바로 길찾기됩니다.';
    }
  }

  urlInput.addEventListener('input', updateParseBadge);
  urlInput.addEventListener('paste', () => setTimeout(updateParseBadge, 10));
  updateParseBadge();

  const errBox = el('p', {
    className: 'hidden text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2',
    role: 'alert'
  });

  const form = el('form', {
    className: 'space-y-3.5',
    onSubmit: (e) => {
      e.preventDefault();
      if (!isVaultUnlocked()) {
        showToast('관리자 잠금이 활성화되어 저장할 수 없습니다.');
        if (closeFn) closeFn();
        return;
      }
      errBox.classList.add('hidden');
      const shortName = nameInput.value.trim();
      if (!shortName) {
        errBox.textContent = '짧은 이름을 입력해 주세요.';
        errBox.classList.remove('hidden');
        return;
      }
      const urlCheck = parseGoogleMapsUrl(urlInput.value);
      if (!urlCheck.ok) {
        errBox.textContent = urlCheck.error;
        errBox.classList.remove('hidden');
        return;
      }

      const region = regionSel.value;
      const def = REGION_DEFAULTS[region] || REGION_DEFAULTS['기타'];
      const manualLat = parseFloat(latInput.value);
      const manualLng = parseFloat(lngInput.value);
      const lat = Number.isFinite(manualLat) ? manualLat : (urlCheck.lat !== null ? urlCheck.lat : def.lat);
      const lng = Number.isFinite(manualLng) ? manualLng : (urlCheck.lng !== null ? urlCheck.lng : def.lng);

      // Slight deterministic jitter for illustrated map pins when multiple custom places share a region
      const existingCount = Object.keys(st.customPlaces || {}).length;
      const x = existingPlace?.x ?? Math.max(8, Math.min(92, def.x + ((existingCount % 5) - 2) * 3));
      const y = existingPlace?.y ?? Math.max(10, Math.min(90, def.y + (Math.floor(existingCount / 5) % 3 - 1) * 4));

      const saved = addOrUpdateCustomPlace({
        id: existingPlace?.id || undefined,
        name: shortName,
        cat: catSel.value,
        region,
        hours: hoursInput.value.trim() || '영업시간 현지 확인',
        familyFit: tipInput.value.trim() || '가족 직접 추가 장소',
        tip: tipInput.value.trim() || '구글맵 링크로 길찾기 가능',
        mapUrl: urlCheck.url,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        x,
        y,
        vietName: shortName,
        vietAddress: shortName + ', Phu Quoc',
        menus: existingPlace?.menus || []
      }, daySel.value);

      if (!saved) {
        showToast('관리자 잠금 해제 후 다시 시도해 주세요.');
        return;
      }

      const dLabel = daySel.value === '0' ? '후보 보관함' : `${daySel.value}일차`;
      showToast(`✅ '${saved.name}' 관리자 초안 저장 (${dLabel} · ${saved.cat}) — 가족 반영은 [총무 예산 → 발행]`, 4500);
      if (closeFn) closeFn();
    }
  }, [
    el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-3' }, [
      el('div', { className: 'space-y-1' }, [
        el('label', { htmlFor: 'paDaySelect', className: 'block text-xs font-extrabold text-slate-700', text: '일자 선택' }),
        daySel
      ]),
      el('div', { className: 'grid grid-cols-2 gap-2' }, [
        el('div', { className: 'space-y-1' }, [
          el('label', { htmlFor: 'paCatSelect', className: 'block text-xs font-extrabold text-slate-700', text: '구분' }),
          catSel
        ]),
        el('div', { className: 'space-y-1' }, [
          el('label', { htmlFor: 'paRegionSelect', className: 'block text-xs font-extrabold text-slate-700', text: '권역' }),
          regionSel
        ])
      ])
    ]),
    el('div', { className: 'space-y-1' }, [
      el('label', { htmlFor: 'paNameInput', className: 'block text-xs font-extrabold text-slate-700', text: '짧은 이름 (지도·일정 표시용)' }),
      nameInput
    ]),
    el('div', { className: 'space-y-1.5' }, [
      el('label', { htmlFor: 'paUrlInput', className: 'block text-xs font-extrabold text-slate-700', text: '구글맵 주소 (복사 후 붙여넣기)' }),
      urlInput,
      parseStatus
    ]),
    el('div', { className: 'grid grid-cols-2 gap-2' }, [
      el('div', { className: 'space-y-1' }, [
        el('label', { htmlFor: 'paLatInput', className: 'block text-[11px] font-bold text-slate-600', text: '위도 (자동/선택)' }),
        latInput
      ]),
      el('div', { className: 'space-y-1' }, [
        el('label', { htmlFor: 'paLngInput', className: 'block text-[11px] font-bold text-slate-600', text: '경도 (자동/선택)' }),
        lngInput
      ])
    ]),
    el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' }, [
      el('div', { className: 'space-y-1' }, [
        el('label', { htmlFor: 'paHoursInput', className: 'block text-[11px] font-bold text-slate-600', text: '영업시간 (선택)' }),
        hoursInput
      ]),
      el('div', { className: 'space-y-1' }, [
        el('label', { htmlFor: 'paTipInput', className: 'block text-[11px] font-bold text-slate-600', text: '메모 / 가족 팁 (선택)' }),
        tipInput
      ])
    ]),
    errBox,
    el('div', { className: 'flex flex-wrap gap-2 pt-2' }, [
      el('button', {
        id: 'paSaveBtn',
        type: 'submit',
        className: 'flex-1 py-3 px-4 rounded-2xl bg-ocean-700 hover:bg-ocean-800 text-white text-sm sm:text-base font-extrabold min-h-[48px]',
        text: existingPlace ? '💾 수정 저장' : '➕ DB 저장 & 일차 반영'
      }),
      existingPlace ? el('button', {
        type: 'button',
        className: 'py-3 px-4 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-sm font-extrabold min-h-[48px]',
        text: '삭제',
        onClick: () => {
          if (!isVaultUnlocked()) {
            showToast('관리자 잠금 해제 후 삭제할 수 있습니다.');
            if (closeFn) closeFn();
            return;
          }
          deleteCustomPlace(existingPlace.id);
          showToast(`'${existingPlace.name}' 삭제 완료 (초안)`);
          if (closeFn) closeFn();
        }
      }) : null
    ])
  ]);

  const dialog = el('div', {
    className: 'w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-4 max-h-[90dvh] overflow-y-auto'
  }, [
    el('div', { className: 'flex items-center justify-between gap-2 border-b border-slate-200 pb-3' }, [
      el('div', {}, [
        el('h2', {
          className: 'text-lg font-extrabold text-slate-900',
          text: existingPlace ? '✏️ 추가 장소 수정' : '➕ 장소 · 식당 추가 (구글맵 복붙)'
        }),
        el('p', {
          className: 'text-xs text-slate-600',
          text: '식당/카페는 맛집 탭에도 자동 표시되며, 선택한 일차 일정에 바로 들어갑니다.'
        })
      ]),
      el('button', {
        type: 'button',
        className: 'px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-extrabold min-h-[44px] min-w-[44px] shrink-0 whitespace-nowrap',
        text: '닫기',
        onClick: () => closeFn && closeFn()
      })
    ]),
    form
  ]);

  closeFn = openModal('placeAdderModal', dialog);
}
