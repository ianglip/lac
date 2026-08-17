-- Toneless pinyin search key for the word bank ("xuexiao" matches 學校).
ALTER TABLE items ADD COLUMN plain TEXT;
CREATE INDEX idx_items_plain ON items(plain);
