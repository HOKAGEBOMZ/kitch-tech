# Демонстрационный каталог создаётся только в пустой базе.
DEMO_PRODUCTS = [
            # Духовые шкафы
            dict(name="Встраиваемый духовой шкаф Midea MO713103GB", price=31578, old_price=57000, brand="Midea", type="Духовые шкафы", width=59.5, height=59.5, depth=56, stock=True, color="Черный", img="img/Midea_MO713103GB-1.jpg", badge="-4%", desc="Идеальное решение для современной кухни."),
            dict(name="Электрический духовой шкаф Weissgauff EOV 312 SW", price=23926, old_price=30126, brand="Weissgauff", type="Духовые шкафы", width=60, height=60, depth=60, stock=True, color="Белый", img="img/Weissgauff_EOV_312_SW-1.jpg", badge="-20%", desc="9 режимов приготовления."),
            dict(name="Электрический встраиваемый духовой шкаф Homsair OEM606BK", price=35670, brand="HOMSair", type="Духовые шкафы", width=56, height=60, depth=55, stock=False, color="Черный", img="img/Homsair_OEM606BK-1.jpg", desc="Вместительный шкаф с сенсорным управлением."),
            dict(name="Духовой шкаф Bosch Serie 4 HBF113BA1R", price=48990, brand="Bosch", type="Духовые шкафы", width=59.4, height=59.5, depth=54.8, stock=True, color="Серебристый", img="img/Bosch_HBF113BA1R-1.jpg", desc="Надежный шкаф с 3D-конвекцией."),
            dict(name="Духовой шкаф Siemens iQ500 HB578GBS0R", price=65000, old_price=72000, brand="Siemens", type="Духовые шкафы", width=59.5, height=59.5, depth=55, stock=True, color="Черный", img="img/Siemens_HB578GBS0R-1.jpg", badge="-10%", desc="Премиальный шкаф с функцией пиролиза."),
            # Холодильники
            dict(name="Холодильник двухкамерный Indesit ITR 4180 W", price=23890, old_price=33890, brand="Indesit", type="Холодильники", width=60, height=185, depth=64, stock=True, color="Белый", img="img/Indesit_ITR_4180_W-1.jpg", badge="-30%", desc="Классический двухкамерный холодильник."),
            dict(name="Холодильник Liebherr CNel 4313", price=75900, brand="Liebherr", type="Холодильники", width=60, height=186, depth=65.7, stock=True, color="Серебристый", img="img/Liebherr_CNel_4313-1.jpg", desc="Холодильник с системой NoFrost."),
            dict(name="Холодильник Samsung RB30A30N0SA", price=32990, old_price=45000, brand="Samsung", type="Холодильники", width=59.5, height=170, depth=64.5, stock=True, color="Серебристый", img="img/Samsung_RB30A30N0SA-1.jpg", badge="-15%", desc="Энергоэффективный холодильник."),
            dict(name="Холодильник Indesit ITR 4180 S", price=25900, brand="Indesit", type="Холодильники", width=60, height=185, depth=64, stock=False, color="Серебристый", img="img/Indesit_ITR_4180_S-1.jpg", desc="Двухкамерный холодильник."),
            # Варочные панели
            dict(name="Газовая варочная панель Midea MG643TGB", price=29990, old_price=33000, brand="Midea", type="Варочные панели", width=60, height=8, depth=51, stock=True, color="Черный", img="img/Midea_MG643TGB-1.jpg", badge="-10%", desc="Газовая панель с чугунными решетками."),
            dict(name="Электрическая варочная панель Krona Sana 60 BL", price=15990, brand="Krona", type="Варочные панели", width=60, height=6, depth=52, stock=True, color="Черный", img="img/Krona_Sana_60_BL-1.jpg", desc="Стеклокерамическая панель."),
            dict(name="Индукционная варочная панель Bosch PUE611BB1E", price=45900, old_price=52000, brand="Bosch", type="Варочные панели", width=59.2, height=5.1, depth=52.2, stock=True, color="Черный", img="img/Bosch_PUE611BB1E-1.jpg", badge="-12%", desc="Индукционная панель с PowerBoost."),
            # Посудомоечные машины
            dict(name="Посудомоечная машина HOMSair DW47M", price=19990, old_price=26000, brand="HOMSair", type="Посудомоечные машины", width=60, height=85, depth=60, stock=True, color="Серебристый", img="img/HOMSair_DW47M-1.jpg", badge="-15%", desc="Вместительная посудомойка на 12 комплектов."),
            dict(name="Посудомоечная машина Samsung DW60A5050BB", price=42990, brand="Samsung", type="Посудомоечные машины", width=59.8, height=81.5, depth=55.5, stock=True, color="Черный", img="img/Samsung_DW60A5050BB-1.jpg", desc="Посудомоечная машина с лучшей сушкой."),
            dict(name="Посудомоечная машина Bosch SMS25AW01R", price=36900, old_price=40000, brand="Bosch", type="Посудомоечные машины", width=60, height=84.5, depth=60, stock=True, color="Белый", img="img/Bosch_SMS25AW01R-1.jpg", badge="-8%", desc="Серия Bosch Serie 2."),
            # Вытяжки
            dict(name="Встраиваемая вытяжка Midea MH60I301B", price=7200, brand="Midea", type="Вытяжки", width=52, height=21, depth=30, stock=True, color="Черный", img="img/Midea_MH60I301B-1.jpg", desc="Современное устройство для очистки воздуха."),
            dict(name="Вытяжка купольная Elica ADELE IX/A/60", price=35000, brand="Elica", type="Вытяжки", width=60, height=115, depth=50, stock=True, color="Серебристый", img="img/Elica_ADELE_IXA60-1.jpg", desc="Купольная вытяжка из нержавеющей стали."),
            dict(name="Вытяжка наклонная Krona LIVA 600 white s", price=18500, old_price=22000, brand="Krona", type="Вытяжки", width=60, height=45, depth=45, stock=True, color="Белый", img="img/Krona_LIVA_600_white_s-1.jpg", badge="-16%", desc="Наклонная вытяжка."),
            # Микроволновки
            dict(name="Микроволновая печь Krona Quantum 44 BL/IX", price=8126, old_price=10126, brand="Krona", type="Микроволновые печи", width=59.5, height=38.8, depth=39, stock=True, color="Серебристый", img="img/Krona_Quantum_44-1.jpg", badge="-20%", desc="Стильная микроволновая печь QUANTUM."),
            dict(name="Микроволновая печь LG MH2044DB", price=7500, brand="LG", type="Микроволновые печи", width=45.5, height=32, depth=25.2, stock=True, color="Черный", img="img/LG_MH2044DB-1.jpg", desc="Компактная печь с грилем."),
            dict(name="Микроволновая печь Samsung ME83KRW-1/BW", price=6200, old_price=7000, brand="Samsung", type="Микроволновые печи", width=48.9, height=27.5, depth=35.6, stock=True, color="Белый", img="img/Samsung_ME83KRW-1-1.jpg", badge="-10%", desc="С биокерамическим покрытием."),
            # Тостеры
            dict(name="Тостер Philips HD2581/00", price=3500, brand="Philips", type="Тостеры", width=27.5, height=18.8, depth=15.6, stock=True, color="Белый", img="img/Philips_HD2581_00-1.jpg", desc="Мощность 830 Вт."),
            dict(name="Тостер Zigmund & Shtain ZTS-8605", price=5500, brand="Zigmund", type="Тостеры", width=30, height=20, depth=18, stock=True, color="Черный", img="img/Zigmund_ZTS-8605-1.jpg", desc="С функцией разморозки и подогрева."),
            dict(name="Тостер Bosch TAT3A014", price=4200, brand="Bosch", type="Тостеры", width=31, height=19, depth=16, stock=True, color="Красный", img="img/Bosch_TAT3A014-1.jpg", desc="Компактный тостер в красном корпусе."),
            # Чайники
            dict(name="Электрический чайник Maunfeld Mgk-616dbk", price=3500, brand="Maunfeld", type="Электрические чайники", width=19.2, height=22.5, depth=26.8, stock=True, color="Черный", img="img/Maunfeld_Mgk-616dbk-1.jpg", desc="Из нержавеющей стали, 1.7 литра."),
            dict(name="Чайник Krona Digitaler Glas Licht KRWK05", price=2500, brand="Krona", type="Электрические чайники", width=23.9, height=22.2, depth=15.8, stock=True, color="Черный", img="img/Krona_KRWK05-1.jpg", desc="Стеклянный чайник с подсветкой."),
            dict(name="Чайник Polaris PWK 1725CGLD", price=3100, brand="Polaris", type="Электрические чайники", width=22, height=25, depth=18, stock=True, color="Серебристый", img="img/Polaris_PWK_1725CGLD-1.jpg", desc="С Wi-Fi управлением."),
            # Кофемашины
            dict(name="Кофемашина Polaris PACM 2055AC", price=45000, brand="Polaris", type="Кофемашины", width=24, height=44, depth=34, stock=True, color="Серебристый", img="img/Polaris_PACM_2055AC-1.jpg", desc="Давление 20 бар."),
            dict(name="Кофеварка Redmond RCM-1510", price=32000, brand="Redmond", type="Кофемашины", width=26.2, height=33, depth=18.6, stock=True, color="Черный", img="img/Redmond_RCM-1510-1.jpg", desc="Капельная кофеварка с таймером."),
            dict(name="Кофемашина Siemens TI303203RW", price=68000, brand="Siemens", type="Кофемашины", width=24.7, height=37.8, depth=42, stock=True, color="Черный", img="img/Siemens_TI303203RW-1.jpg", desc="Керамическая кофемолка, 15 бар."),
            # Блендеры
            dict(name="Погружной блендер Red Solution RHB-2987", price=3500, brand="Red", type="Блендеры", width=15, height=25, depth=26, stock=True, color="Черный", img="img/Red_Solution_RHB-2987-1.jpg", desc="С мощным мотором и набором насадок."),
            dict(name="Блендер погружной Polaris PHB 0715A", price=4200, brand="Polaris", type="Блендеры", width=15, height=40, depth=15, stock=True, color="Белый", img="img/Polaris_PHB_0715A-1.jpg", desc="С металлическим валом."),
            dict(name="Блендер Bosch MSM2610B", price=3800, brand="Bosch", type="Блендеры", width=15, height=38, depth=15, stock=True, color="Белый", img="img/Bosch_MSM2610B-1.jpg", desc="600 Вт, с мерным стаканом."),
        ]

for product in DEMO_PRODUCTS:
    product["stock"] = 5 if product["stock"] else 0

# Позиция с одним остатком нужна для проверки списания при заказе.
if len(DEMO_PRODUCTS) > 1:
    DEMO_PRODUCTS[1]["stock"] = 1
