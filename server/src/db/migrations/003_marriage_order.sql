-- 003_marriage_order: thứ tự hôn nhân & ghi chú cho trường hợp một người có nhiều vợ/chồng.
-- ordinal: 1 = vợ cả / chồng thứ nhất, 2 = vợ hai ... (NULL = chưa xác định, sắp theo năm sinh)
-- note   : vd "Tục huyền", "Vợ lẽ", "Đã ly hôn", "Tái giá"
ALTER TABLE marriages ADD COLUMN ordinal INTEGER CHECK (ordinal IS NULL OR ordinal >= 1);
ALTER TABLE marriages ADD COLUMN note TEXT;
