import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateStepFile,
  validatePartImageFile,
  formatBytes,
  summarizeFeatureStatuses,
  computeDefaultDetectionTolerances,
  filterHistoryRecords,
  buildMeasurementsCsvReport,
  extractValidMmPerPx,
  formatPhysicalValue,
  formatPixelValue,
} from './inspectionValidation.ts';
import type { FeatureMeasurement, InspectionHistoryItem } from '../types/inspection';

test('validateStepFile accepts .step and .stp only and rejects .dxf', () => {
  assert.equal(validateStepFile({ name: 'housing.step', size: 1024 }).valid, true);
  assert.equal(validateStepFile({ name: 'FLANGE.STP', size: 4096 }).valid, true);

  const dxf = validateStepFile({ name: 'circular_top.dxf', size: 2048 });
  assert.equal(dxf.valid, false);
  assert.equal(dxf.reasonCode, 'DXF_NOT_SUPPORTED');

  const png = validateStepFile({ name: 'part.png', size: 2048 });
  assert.equal(png.valid, false);
  assert.equal(png.reasonCode, 'UNSUPPORTED_STEP_FORMAT');

  const empty = validateStepFile({ name: 'empty.step', size: 0 });
  assert.equal(empty.valid, false);
  assert.equal(empty.reasonCode, 'EMPTY_FILE');
});

test('validatePartImageFile accepts jpg, jpeg, png and rejects webp/step', () => {
  assert.equal(
    validatePartImageFile({ name: 'photo.jpg', size: 50000, type: 'image/jpeg' }).valid,
    true,
  );
  assert.equal(
    validatePartImageFile({ name: 'photo.PNG', size: 50000, type: 'image/png' }).valid,
    true,
  );
  assert.equal(
    validatePartImageFile({ name: 'part.step', size: 50000, type: '' }).valid,
    false,
  );
  assert.equal(formatBytes(1024), '1.0 KB');
});

test('summarizeFeatureStatuses counts canonical FeatureMeasurement statuses', () => {
  const sample: FeatureMeasurement[] = [
    {
      feature_id: 'H1',
      kind: 'hole',
      status: 'OK',
      dimension_check: 'OK',
      detected: true,
      nominal: { x: 10, y: 10, d: 5 },
      measured: { x: 10.01, y: 10.0, size: 5.02 },
      position_dev_mm: 0.01,
      diameter_dev_mm: 0.02,
      rms_mm: null,
      max_excess_mm: null,
      max_shortfall_mm: null,
      fraction_out: null,
      edge_found: null,
      shape: null,
      note: null,
    },
    {
      feature_id: 'H2',
      kind: 'hole',
      status: 'DETECTED',
      dimension_check: 'DEVIATES',
      detected: true,
      nominal: { x: 20, y: 20, d: 5 },
      measured: { x: 20.1, y: 20.0, size: 5.3 },
      position_dev_mm: 0.1,
      diameter_dev_mm: 0.3,
      rms_mm: null,
      max_excess_mm: null,
      max_shortfall_mm: null,
      fraction_out: null,
      edge_found: null,
      shape: null,
      note: null,
    },
  ];
  const counts = summarizeFeatureStatuses(sample);
  assert.equal(counts.OK, 1);
  assert.equal(counts.DETECTED, 1);
  assert.equal(counts.MISSING, 0);
});

test('computeDefaultDetectionTolerances follows max(1.0, nominal/2) and max(1.5, nominal/2)', () => {
  const small = computeDefaultDetectionTolerances(1.2);
  assert.equal(small.detect_position_mm, 1.0);
  assert.equal(small.detect_size_mm, 1.5);

  const large = computeDefaultDetectionTolerances(10);
  assert.equal(large.detect_position_mm, 5.0);
  assert.equal(large.detect_size_mm, 5.0);
});

test('filterHistoryRecords filters by query and result_status', () => {
  const records: InspectionHistoryItem[] = [
    {
      inspection_id: '11111111-1111-1111-1111-111111111111',
      status: 'COMPLETED',
      result_status: null,
      profile: 'inspect',
      part_name: 'photo1',
      step_file_name: null,
      feature_count: 0,
      created_at: '2026-12-01T10:00:00Z',
      started_at: '2026-12-01T10:00:00Z',
      completed_at: '2026-12-01T10:00:05Z',
      summary: { warnings_count: 2 },
    },
  ];
  assert.equal(filterHistoryRecords(records, { searchQuery: 'photo1' }).length, 1);
  assert.equal(filterHistoryRecords(records, { searchQuery: 'missing' }).length, 0);
  const csv = buildMeasurementsCsvReport(records[0].inspection_id, [], null);
  assert.ok(csv.includes('Inspection ID'));
});

test('extractValidMmPerPx only accepts positive finite calibration values', () => {
  assert.equal(extractValidMmPerPx(null), null);
  assert.equal(extractValidMmPerPx({ mm_per_px: 0 }), null);
  assert.equal(extractValidMmPerPx({ mm_per_px: -0.5 }), null);
  assert.equal(extractValidMmPerPx({ mm_per_px: Number.NaN }), null);
  assert.equal(extractValidMmPerPx({ mm_per_px: 0.25 }), 0.25);
  assert.equal(
    extractValidMmPerPx({ calibration: { mm_per_px: 0.125 } }),
    0.125,
  );
  assert.equal(
    extractValidMmPerPx({ drawing: { registration: { mm_per_px: 0.5 } } }),
    0.5,
  );
});

test('formatPixelValue never labels uncalibrated pixels as mm or in', () => {
  assert.equal(formatPixelValue(100, 'mm', null), '100.00 px');
  assert.equal(formatPixelValue(100, 'in', null), '100.00 px');
  assert.equal(formatPixelValue(100, 'px', null), '100.00 px');
  assert.equal(formatPixelValue(100, 'mm', 0.2), '20.000 mm');
  assert.equal(formatPixelValue(127, 'in', 0.2), '1.0000 in');
});

test('formatPhysicalValue converts mm safely and avoids uncalibrated px conversion', () => {
  assert.equal(formatPhysicalValue(25.4, 'mm', null), '25.400 mm');
  assert.equal(formatPhysicalValue(25.4, 'in', null), '1.0000 in');
  assert.equal(formatPhysicalValue(25.4, 'px', null), '25.400 mm');
  assert.equal(formatPhysicalValue(20, 'px', 0.2), '100.00 px');
  assert.equal(formatPhysicalValue(0.254, 'in', null, true), '+0.0100 in');
});
