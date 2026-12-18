import { test } from 'node:test';
import assert from 'node:assert/strict';

import { decodePolyline, etaMinutes, formatPhone, loginIdentifier, normalizePhone, parseCoords, routeLength, snapToRoute } from '../src/lib/personelUtil.ts';

test('telefon numarası', () => {
  assert.equal(normalizePhone('0532 123 45 67'), '905321234567');
  assert.equal(normalizePhone('532-123-4567'), '905321234567');
  assert.equal(normalizePhone('+90 532 123 45 67'), '905321234567');
  assert.equal(normalizePhone('12345'), null);
  assert.equal(formatPhone('905321234567'), '0532 123 45 67');
});

test('giriş: telefon ya da e-posta', () => {
  assert.equal(loginIdentifier('0532 123 45 67'), '905321234567@personel.gunluk-asistan.app');
  assert.equal(loginIdentifier(' ali@ornek.com '), 'ali@ornek.com');
});

test('polyline ve rotaya iz düşürme', () => {
  const pts = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  assert.deepEqual(pts[0], { latitude: 38.5, longitude: -120.2 });
  assert.equal(pts.length, 3);
  const line = [
    { latitude: 37.0, longitude: 37.0 },
    { latitude: 37.01, longitude: 37.0 },
    { latitude: 37.02, longitude: 37.0 },
  ];
  const len = routeLength(line);
  assert.ok(Math.abs(len - 2224) < 5);
  const s = snapToRoute(line, { latitude: 37.015, longitude: 37.0005 });
  assert.ok(Math.abs(s.point.latitude - 37.015) < 1e-6);
  assert.ok(s.off > 40 && s.off < 50);
  assert.ok(Math.abs(s.along - 1658) < 10);
});

test('tahmini varış', () => {
  const line = [
    { latitude: 37.0, longitude: 37.0 },
    { latitude: 37.02, longitude: 37.0 },
  ];
  const route = { id: 'r', yon: 'sabah' as const, polyline: '', mesafe_m: 2200, sure_sn: 220, trafikli_sure_sn: 440, hesaplandi_at: '' };
  // 1 km kalan, 0.2 sn/m → 200 sn → ~3 dk
  assert.equal(etaMinutes(route, line, { latitude: 37.0, longitude: 37.0 }, 1000), 3);
  // nokta geçildi
  assert.equal(etaMinutes(route, line, { latitude: 37.02, longitude: 37.0 }, 500), null);
});

test('koordinat okuma', () => {
  assert.deepEqual(parseCoords('37,1469889, 37,4056182'), { lat: 37.1469889, lng: 37.4056182 });
  assert.deepEqual(parseCoords('37.0682427,37.3439485'), { lat: 37.0682427, lng: 37.3439485 });
  assert.equal(parseCoords('abc'), null);
});
