-- Mahur Deri — tam şema. Bir kez çalıştır.

create table if not exists public.products (
  id bigserial primary key,
  slug text unique not null,
  name text not null,
  category text not null,
  description text,
  price numeric(10,2) not null,
  old_price numeric(10,2),
  image_url text,
  colors jsonb not null default '[]'::jsonb,
  capacity_cards int default 0,
  capacity_cash text,
  closure text,
  badge text,
  sort int default 100,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  code text unique not null,
  customer_name text not null,
  phone text not null,
  email text,
  city text not null,
  address text not null,
  gift_note text,
  delivery text default 'hediye',
  total numeric(10,2) not null,
  status text not null default 'yeni',
  created_at timestamptz not null default now()
);

alter table public.orders add column if not exists user_id uuid references auth.users(id) on delete cascade;

create table if not exists public.order_items (
  id bigserial primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id bigint references public.products(id),
  name text not null,
  price numeric(10,2) not null,
  qty int not null check (qty > 0),
  color text
);

create index if not exists orders_user_idx on public.orders(user_id);
create index if not exists items_order_idx on public.order_items(order_id);

alter table public.products    enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;

-- Eski politikalar varsa temizle
drop policy if exists "urunleri oku"          on public.products;
drop policy if exists "siparis ekle"          on public.orders;
drop policy if exists "siparis oku"           on public.orders;
drop policy if exists "kalem ekle"            on public.order_items;
drop policy if exists "kalem oku"             on public.order_items;
drop policy if exists "siparis kalemi ekle"   on public.order_items;
drop policy if exists "siparis kalemi oku"    on public.order_items;

-- Ürünler: herkes yalnız aktif ürünleri okur
create policy "urunleri oku" on public.products
  for select using (active = true);

-- Sipariş: giriş yapan kullanıcı kendi adına ekler, yalnız kendi siparişini okur
create policy "siparis ekle" on public.orders
  for insert with check (auth.uid() = user_id);

create policy "siparis oku" on public.orders
  for select using (auth.uid() = user_id);

-- Sipariş kalemleri: üst siparişin sahibi ise
create policy "siparis kalemi ekle" on public.order_items
  for insert with check (exists (
    select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()
  ));

create policy "siparis kalemi oku" on public.order_items
  for select using (exists (
    select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()
  ));

-- Örnek ürünler
insert into public.products (slug,name,category,description,price,old_price,image_url,colors,capacity_cards,capacity_cash,closure,badge,sort) values
('panter','Panter','cüzdan','Kabartma amblemli, çift renk hakiki deri cüzdan.',669.99,1339.98,'https://lorienseparis.com/cdn/shop/files/Mermer_uzerinde_panter_amblemli_deri_cuzdan-2.png?v=1797529551&width=1200','[{"ad":"Siyah/taba","kod":"#1a1512"},{"ad":"Kahve","kod":"#4a2f1d"}]',12,'40 banknot','Kapaklı','yeni',10),
('vento','Vento','cüzdan','Çıtçıtlı kapak, on kart gözü ve banknot bölmesi.',599,1198,'https://lorienseparis.com/cdn/shop/files/loriense-vento-genis.jpg?v=1797984129&width=2400','[{"ad":"Taba","kod":"#b07a45"},{"ad":"Fildişi","kod":"#e8dcc8"},{"ad":"Siyah","kod":"#17130f"}]',10,'50 banknot','Çıtçıtlı kapak','',20),
('nero','Nero','kartlık','Yalnız kart taşıyanlar için ince, sert kartlık.',499.99,999.98,'https://lorienseparis.com/cdn/shop/files/Mermer_uzerinde_acik_siyah_kartlik-1.png?v=1797540701&width=900','[{"ad":"Siyah","kod":"#141110"},{"ad":"Kahve","kod":"#3a271a"}]',10,'Yok','İkiye katlanır','',30),
('milano','Milano','çanta','Fermuarlı el çantası, üç renkte.',1699,3398,'https://lorienseparis.com/cdn/shop/files/Espresso_kahverengi_LORIENSE_deri_clutch.png?v=1797844883&width=1200','[{"ad":"Espresso","kod":"#3b241a"},{"ad":"Taba","kod":"#a06b3d"},{"ad":"Siyah","kod":"#131010"}]',0,'İç bölme','Fermuar','',40),
('kanguru','Kanguru','cüzdan','Klasik erkek cüzdanı, iki renk.',579.99,1159.98,'https://lorienseparis.com/cdn/shop/files/Krem_mermerde_acik_kestane_deri_cuzdan-3.png?v=1797530613&width=900','[{"ad":"Kestane","kod":"#5a3520"},{"ad":"Siyah","kod":"#151110"}]',7,'50 banknot','İkiye katlanır','',50),
('magno','Magno','cüzdan','Mıknatıslı kapak, az kart ve biraz nakit.',629.99,1259.98,'https://lorienseparis.com/cdn/shop/files/64680b82-19fd-4da5-b118-b24c07037767.png?v=1797538889&width=900','[{"ad":"Koyu kahve","kod":"#3b2a1e"},{"ad":"Taba","kod":"#a26c3e"}]',4,'25 banknot','Mıknatıslı','',60),
('ravel','Ravel','kartlık','Kemerli kartlık, kimliğin için şeffaf göz.',529.99,1059.98,'https://lorienseparis.com/cdn/shop/files/loriense-uclu-genis-2.jpg?v=1797985835&width=2400','[{"ad":"Tütün","kod":"#7a4a24"}]',7,'—','Kemerli','',70),
('duo','Duo','kartlık','Çıtçıtlı kartlık, iki renk bir arada.',549.99,1099.98,'https://lorienseparis.com/cdn/shop/files/Siyah_ve_taba_DUO_kartlik-1.png?v=1797531444&width=1200','[{"ad":"Siyah/taba","kod":"#1a1512"}]',9,'2.000 TL’ye kadar','Çıtçıtlı','',80)
on conflict (slug) do update set
  image_url = excluded.image_url, price = excluded.price, old_price = excluded.old_price,
  description = excluded.description, colors = excluded.colors;
