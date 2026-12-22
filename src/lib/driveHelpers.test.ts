import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriveModelQuery,
  computeTransferPercent,
  formatFileSize,
  isSupportedModelFile,
  stripModelExtension,
} from './driveHelpers';

test('model filename check accepts glb and gltf regardless of case', () => {
  assert.equal(isSupportedModelFile('atlas.glb'), true);
  assert.equal(isSupportedModelFile('MECH_MK2.GLB'), true);
  assert.equal(isSupportedModelFile('rifle.gltf'), true);
  assert.equal(isSupportedModelFile('notes.txt'), false);
  assert.equal(stripModelExtension('Heavy_Titan.glb'), 'Heavy_Titan');
});

test('file size formatting handles large 50MB-90MB models clearly', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2 KB');
  assert.equal(formatFileSize(73 * 1024 * 1024), '73.0 MB');
  assert.equal(formatFileSize('94371840'), '90.0 MB');
  assert.equal(formatFileSize(null), 'Size unknown');
});

test('drive query filters by folder when requested and excludes trash', () => {
  const folderQuery = buildDriveModelQuery('abc123', false);
  assert.ok(folderQuery.includes("'abc123' in parents"));
  assert.ok(folderQuery.includes('trashed = false'));
  assert.ok(folderQuery.includes('.glb'));

  const allQuery = buildDriveModelQuery('abc123', true);
  assert.ok(!allQuery.includes("'abc123' in parents"));
  assert.ok(allQuery.includes('trashed = false'));
});

test('transfer percent clamps safely between 0 and 100', () => {
  assert.equal(computeTransferPercent(45, 90), 50);
  assert.equal(computeTransferPercent(120, 90), 100);
  assert.equal(computeTransferPercent(10, 0), 0);
});
