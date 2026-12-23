import { transaction } from '../db/index.js';
import { badRequest } from '../utils/httpError.js';
import { logAudit } from './auditService.js';
import { exportContent, importContent } from './contentService.js';
import { getTreeData, importPersonsRaw } from './personService.js';
import { getSettings, updateSettings } from './settingsService.js';

/**
 * File sao lưu JSON. version 1 (bản đầu) chỉ có persons/marriages/parentChild;
 * version 2 thêm posts, fund, events, settings. Không gồm tài khoản & file ảnh (thư mục server/uploads).
 */
export async function exportAll() {
  return {
    app: 'family-tree',
    version: 2,
    exportedAt: new Date().toISOString(),
    settings: await getSettings(),
    ...(await getTreeData()),
    ...(await exportContent()),
  };
}

export async function importAll(data, user) {
  if (!data || !Array.isArray(data.persons)) throw badRequest('File sao lưu không hợp lệ (thiếu danh sách persons)');
  const marriages = Array.isArray(data.marriages) ? data.marriages : [];
  const parentChild = Array.isArray(data.parentChild) ? data.parentChild : [];

  await transaction(async () => {
    await importPersonsRaw(data.persons, marriages, parentChild);
    await importContent(data);
    if (data.settings && typeof data.settings === 'object') {
      const { clanName, origin, intro, visibility, hideLivingDetails } = data.settings;
      await updateSettings(
        Object.fromEntries(Object.entries({ clanName, origin, intro, visibility, hideLivingDetails }).filter(([, v]) => v !== undefined)),
        user,
      );
    }
    await logAudit({ user, action: 'import', entityType: 'backup', summary: `Khôi phục từ file sao lưu: ${data.persons.length} thành viên` });
  });

  return { persons: data.persons.length, marriages: marriages.length, parentChild: parentChild.length };
}
