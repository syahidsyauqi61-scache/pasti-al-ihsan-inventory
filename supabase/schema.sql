CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL DEFAULT 'GURU' CHECK (role IN ('ADMIN', 'GURU')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.categories (name, description) VALUES
    ('Alat Tulis', 'Pensel, pen, pemadam, pembaris, buku latihan dan alat tulis pelajar'),
    ('Buku', 'Buku teks PASTI, buku aktiviti, buku bacaan dan modul pembelajaran'),
    ('Pakaian', 'Baju sukan, t-shirt aktiviti dan pakaian tambahan'),
    ('Uniform', 'Pakaian seragam rasmi pelajar PASTI lelaki dan perempuan'),
    ('Keperluan Sekolah', 'Beg sekolah, botol air, tanda nama dan kelengkapan harian'),
    ('Lain-lain', 'Barangan am dan keperluan lain')
ON CONFLICT (name) DO NOTHING;

CREATE SEQUENCE IF NOT EXISTS public.product_code_seq START 1;

CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    item_code TEXT NOT NULL UNIQUE DEFAULT ('PST-' || LPAD(nextval('public.product_code_seq')::TEXT, 4, '0')),
    name TEXT NOT NULL,
    category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    min_stock_alert INTEGER NOT NULL DEFAULT 5 CHECK (min_stock_alert >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    image_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE SEQUENCE IF NOT EXISTS public.sale_trx_seq START 1;

CREATE TABLE IF NOT EXISTS public.sales (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    transaction_no TEXT NOT NULL UNIQUE DEFAULT ('TRX-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD(nextval('public.sale_trx_seq')::TEXT, 5, '0')),
    teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    teacher_name_snapshot TEXT NOT NULL,
    total_items INTEGER NOT NULL CHECK (total_items > 0),
    total_quantity INTEGER NOT NULL CHECK (total_quantity > 0),
    total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    idempotency_key TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sale_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    product_code_snapshot TEXT NOT NULL,
    product_name_snapshot TEXT NOT NULL,
    unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.stock_movements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('INITIAL', 'IN', 'OUT_SALE', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT')),
    previous_stock INTEGER NOT NULL,
    quantity_change INTEGER NOT NULL,
    new_stock INTEGER NOT NULL CHECK (new_stock >= 0),
    reason TEXT,
    reference_id TEXT,
    performed_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_active ON public.products(is_active);
CREATE INDEX IF NOT EXISTS idx_sales_teacher ON public.sales(teacher_id);
CREATE INDEX IF NOT EXISTS idx_sales_created_at ON public.sales(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON public.sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product ON public.sale_items(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON public.stock_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_created_at ON public.stock_movements(created_at DESC);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
    BEFORE UPDATE ON public.products
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, email, role)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'role', 'GURU')
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'ADMIN' AND is_active = TRUE
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Pengguna boleh lihat profil sendiri dan Admin lihat semua" ON public.profiles;
CREATE POLICY "Pengguna boleh lihat profil sendiri dan Admin lihat semua"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Admin sahaja boleh kemaskini profil" ON public.profiles;
CREATE POLICY "Admin sahaja boleh kemaskini profil"
    ON public.profiles FOR UPDATE
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Semua pengguna log masuk boleh lihat kategori" ON public.categories;
CREATE POLICY "Semua pengguna log masuk boleh lihat kategori"
    ON public.categories FOR SELECT
    USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Admin sahaja boleh urus kategori" ON public.categories;
CREATE POLICY "Admin sahaja boleh urus kategori"
    ON public.categories FOR ALL
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin lihat semua item, Guru lihat item aktif sahaja" ON public.products;
CREATE POLICY "Admin lihat semua item, Guru lihat item aktif sahaja"
    ON public.products FOR SELECT
    USING (public.is_admin() OR (auth.role() = 'authenticated' AND is_active = TRUE));

DROP POLICY IF EXISTS "Admin sahaja boleh tambah item" ON public.products;
CREATE POLICY "Admin sahaja boleh tambah item"
    ON public.products FOR INSERT
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin sahaja boleh kemaskini item" ON public.products;
CREATE POLICY "Admin sahaja boleh kemaskini item"
    ON public.products FOR UPDATE
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin sahaja boleh padam item" ON public.products;
CREATE POLICY "Admin sahaja boleh padam item"
    ON public.products FOR DELETE
    USING (public.is_admin());

DROP POLICY IF EXISTS "Admin lihat semua jualan, Guru lihat belian sendiri" ON public.sales;
CREATE POLICY "Admin lihat semua jualan, Guru lihat belian sendiri"
    ON public.sales FOR SELECT
    USING (public.is_admin() OR teacher_id = auth.uid());

DROP POLICY IF EXISTS "Admin lihat semua butiran jualan, Guru lihat butiran sendiri" ON public.sale_items;
CREATE POLICY "Admin lihat semua butiran jualan, Guru lihat butiran sendiri"
    ON public.sale_items FOR SELECT
    USING (
        public.is_admin() OR EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = sale_items.sale_id AND s.teacher_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Admin sahaja boleh lihat pergerakan stok" ON public.stock_movements;
CREATE POLICY "Admin sahaja boleh lihat pergerakan stok"
    ON public.stock_movements FOR SELECT
    USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.process_teacher_purchase(
    p_items JSONB,
    p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_teacher_name TEXT;
    v_is_active BOOLEAN;
    v_existing_sale RECORD;
    v_sale_id UUID;
    v_transaction_no TEXT;
    v_item JSONB;
    v_product RECORD;
    v_qty INTEGER;
    v_subtotal NUMERIC(12, 2);
    v_total_amount NUMERIC(12, 2) := 0;
    v_total_quantity INTEGER := 0;
    v_total_items INTEGER := 0;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Sesi tidak sah. Sila log masuk semula.';
    END IF;

    SELECT full_name, is_active INTO v_teacher_name, v_is_active
    FROM public.profiles WHERE id = v_user_id;

    IF v_teacher_name IS NULL OR v_is_active IS FALSE THEN
        RAISE EXCEPTION 'Akaun pengguna tidak dijumpai atau tidak aktif.';
    END IF;

    IF p_idempotency_key IS NOT NULL THEN
        SELECT id, transaction_no, total_amount INTO v_existing_sale
        FROM public.sales WHERE idempotency_key = p_idempotency_key;

        IF FOUND THEN
            RETURN jsonb_build_object(
                'success', TRUE,
                'sale_id', v_existing_sale.id,
                'transaction_no', v_existing_sale.transaction_no,
                'total_amount', v_existing_sale.total_amount,
                'duplicate_prevented', TRUE
            );
        END IF;
    END IF;

    IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Troli kosong. Sila pilih sekurang-kurangnya satu item.';
    END IF;

    INSERT INTO public.sales (
        teacher_id,
        teacher_name_snapshot,
        total_items,
        total_quantity,
        total_amount,
        idempotency_key
    ) VALUES (
        v_user_id,
        v_teacher_name,
        1,
        1,
        0,
        p_idempotency_key
    )
    RETURNING id, transaction_no INTO v_sale_id, v_transaction_no;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_qty := (v_item->>'quantity')::INTEGER;

        IF v_qty IS NULL OR v_qty <= 0 THEN
            RAISE EXCEPTION 'Kuantiti item tidak sah.';
        END IF;

        SELECT * INTO v_product
        FROM public.products
        WHERE id = (v_item->>'product_id')::UUID
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Item tidak dijumpai dalam pangkalan data.';
        END IF;

        IF v_product.is_active IS FALSE THEN
            RAISE EXCEPTION 'Item "%" tidak lagi aktif untuk dijual.', v_product.name;
        END IF;

        IF v_product.stock_quantity < v_qty THEN
            RAISE EXCEPTION 'Stok tidak mencukupi untuk "%". Baki semasa: %', v_product.name, v_product.stock_quantity;
        END IF;

        v_subtotal := ROUND(v_product.price * v_qty, 2);
        v_total_amount := v_total_amount + v_subtotal;
        v_total_quantity := v_total_quantity + v_qty;
        v_total_items := v_total_items + 1;

        INSERT INTO public.sale_items (
            sale_id,
            product_id,
            product_code_snapshot,
            product_name_snapshot,
            unit_price,
            quantity,
            subtotal
        ) VALUES (
            v_sale_id,
            v_product.id,
            v_product.item_code,
            v_product.name,
            v_product.price,
            v_qty,
            v_subtotal
        );

        UPDATE public.products
        SET stock_quantity = v_product.stock_quantity - v_qty
        WHERE id = v_product.id;

        INSERT INTO public.stock_movements (
            product_id,
            movement_type,
            previous_stock,
            quantity_change,
            new_stock,
            reason,
            reference_id,
            performed_by
        ) VALUES (
            v_product.id,
            'OUT_SALE',
            v_product.stock_quantity,
            -v_qty,
            v_product.stock_quantity - v_qty,
            'Belian oleh Guru: ' || v_teacher_name,
            v_transaction_no,
            v_user_id
        );
    END LOOP;

    UPDATE public.sales
    SET
        total_items = v_total_items,
        total_quantity = v_total_quantity,
        total_amount = v_total_amount
    WHERE id = v_sale_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'sale_id', v_sale_id,
        'transaction_no', v_transaction_no,
        'total_amount', v_total_amount
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.adjust_product_stock(
    p_product_id UUID,
    p_adjustment_type TEXT,
    p_quantity INTEGER,
    p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_product RECORD;
    v_new_stock INTEGER;
    v_qty_change INTEGER;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Akses ditolak. Hanya Admin boleh melaraskan stok.';
    END IF;

    IF p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'Kuantiti mesti lebih besar daripada sifar.';
    END IF;

    IF p_reason IS NULL OR TRIM(p_reason) = '' THEN
        RAISE EXCEPTION 'Sila nyatakan sebab atau catatan pelarasan stok.';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = p_product_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Produk tidak dijumpai.';
    END IF;

    IF p_adjustment_type IN ('IN', 'ADJUSTMENT_IN') THEN
        v_qty_change := p_quantity;
        v_new_stock := v_product.stock_quantity + p_quantity;
    ELSIF p_adjustment_type = 'ADJUSTMENT_OUT' THEN
        IF v_product.stock_quantity < p_quantity THEN
            RAISE EXCEPTION 'Baki stok tidak mencukupi untuk ditolak. Baki semasa: %', v_product.stock_quantity;
        END IF;
        v_qty_change := -p_quantity;
        v_new_stock := v_product.stock_quantity - p_quantity;
    ELSE
        RAISE EXCEPTION 'Jenis pelarasan tidak sah.';
    END IF;

    UPDATE public.products
    SET stock_quantity = v_new_stock
    WHERE id = p_product_id;

    INSERT INTO public.stock_movements (
        product_id,
        movement_type,
        previous_stock,
        quantity_change,
        new_stock,
        reason,
        performed_by
    ) VALUES (
        p_product_id,
        p_adjustment_type,
        v_product.stock_quantity,
        v_qty_change,
        v_new_stock,
        TRIM(p_reason),
        v_user_id
    );

    RETURN jsonb_build_object(
        'success', TRUE,
        'previous_stock', v_product.stock_quantity,
        'new_stock', v_new_stock
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.create_product_with_initial_stock(
    p_name TEXT,
    p_category_id UUID,
    p_price NUMERIC,
    p_initial_stock INTEGER,
    p_min_stock_alert INTEGER DEFAULT 5,
    p_is_active BOOLEAN DEFAULT TRUE,
    p_image_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_new_product RECORD;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Akses ditolak. Hanya Admin boleh menambah item.';
    END IF;

    INSERT INTO public.products (
        name,
        category_id,
        price,
        stock_quantity,
        min_stock_alert,
        is_active,
        image_url
    ) VALUES (
        TRIM(p_name),
        p_category_id,
        p_price,
        COALESCE(p_initial_stock, 0),
        COALESCE(p_min_stock_alert, 5),
        COALESCE(p_is_active, TRUE),
        NULLIF(TRIM(p_image_url), '')
    )
    RETURNING * INTO v_new_product;

    IF COALESCE(p_initial_stock, 0) > 0 THEN
        INSERT INTO public.stock_movements (
            product_id,
            movement_type,
            previous_stock,
            quantity_change,
            new_stock,
            reason,
            performed_by
        ) VALUES (
            v_new_product.id,
            'INITIAL',
            0,
            p_initial_stock,
            p_initial_stock,
            'Stok awal pendaftaran item baharu',
            v_user_id
        );
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'product_id', v_new_product.id,
        'item_code', v_new_product.item_code
    );
END;
$$;