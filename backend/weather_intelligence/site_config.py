"""
Real solar site registry — imported from Map_Data_20260322_044747.csv
57 sites across Korea, Japan, Singapore, and Taiwan.

DO NOT edit latitude/longitude manually — re-export from the portal.
"""

from .schemas import WeatherSite

REAL_SITES: list[WeatherSite] = [

    # ══════════════════════════════════════════════════════════
    #  KOREA — Korea-Blackwood portfolio  (46 sites)
    # ══════════════════════════════════════════════════════════

    WeatherSite(site_id="KR_BW_02", site_name="Protestant Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.79136792, longitude=126.7246572, capacity_mw=0.35),

    WeatherSite(site_id="KR_BW_03", site_name="Wolchulsan 3 Solar Power Plant",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.7600618, longitude=126.5131058, capacity_mw=0.10),

    WeatherSite(site_id="KR_BW_04", site_name="Flower Lantern Solar Light",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.60323975, longitude=126.3396705, capacity_mw=0.95),

    WeatherSite(site_id="KR_BW_05", site_name="Marutae Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.94428756, longitude=126.617657, capacity_mw=1.00),

    WeatherSite(site_id="KR_BW_06", site_name="Narae Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.9433028, longitude=126.6181114, capacity_mw=1.00),

    WeatherSite(site_id="KR_BW_07", site_name="Nuri Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.94397927, longitude=126.6162924, capacity_mw=1.00),

    WeatherSite(site_id="KR_BW_08", site_name="Dodam Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.94364253, longitude=126.6160667, capacity_mw=1.00),

    WeatherSite(site_id="KR_BW_09", site_name="Andeok Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=33.29040649, longitude=126.3330078, capacity_mw=1.20),

    WeatherSite(site_id="KR_BW_10", site_name="Flower Garam Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.94595943, longitude=126.7800054, capacity_mw=0.20),

    WeatherSite(site_id="KR_BW_11", site_name="Narin Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.94548745, longitude=126.7796251, capacity_mw=0.75),

    WeatherSite(site_id="KR_BW_12", site_name="Solgil Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.85310928, longitude=126.5886649, capacity_mw=1.00),

    WeatherSite(site_id="KR_BW_13", site_name="Sophisticated Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.85975996, longitude=126.6706728, capacity_mw=0.99),

    WeatherSite(site_id="KR_BW_14", site_name="Top Infra Electric Security Solar",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=35.62719337, longitude=126.6619623, capacity_mw=0.38),

    WeatherSite(site_id="KR_BW_15", site_name="Top Infra Electric Shinheung Solar",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=35.70311618, longitude=126.7290858, capacity_mw=0.38),

    WeatherSite(site_id="KR_BW_16", site_name="True Light Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=36.41558707, longitude=128.2555746, capacity_mw=1.00),

    WeatherSite(site_id="KR_BW_18", site_name="Nanum Scholarship Foundation (Yeongnak) Solar",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=33.26098192, longitude=126.2054814, capacity_mw=0.48),

    WeatherSite(site_id="KR_BW_19", site_name="Changgi Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=36.59031267, longitude=126.3673155, capacity_mw=2.91),

    WeatherSite(site_id="KR_BW_20", site_name="Gayoung Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.93217, longitude=126.6581977, capacity_mw=0.32),

    WeatherSite(site_id="KR_BW_21", site_name="Bayong Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=36.73083577, longitude=128.5192908, capacity_mw=0.99),

    WeatherSite(site_id="KR_BW_22", site_name="Self-Employed Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=35.04543074, longitude=127.3466162, capacity_mw=0.50),

    WeatherSite(site_id="KR_BW_23", site_name="Gaile Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=36.7304648, longitude=128.5188088, capacity_mw=0.10),

    WeatherSite(site_id="KR_BW_24", site_name="EX Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.70899602, longitude=126.6353712, capacity_mw=0.70),

    WeatherSite(site_id="KR_BW_25", site_name="Gusu Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.47404618, longitude=126.8050818, capacity_mw=0.06),

    WeatherSite(site_id="KR_BW_26", site_name="Namjeongsu Solar Power Plant",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.76761324, longitude=127.2422115, capacity_mw=25.04),

    WeatherSite(site_id="KR_BW_27", site_name="TIS Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.79482669, longitude=126.6768783, capacity_mw=0.39),

    WeatherSite(site_id="KR_BW_28", site_name="Gangjin Port Village Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.53209388, longitude=126.7104214, capacity_mw=9.96),

    WeatherSite(site_id="KR_BW_29", site_name="Ten-Stage Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.94494206, longitude=126.6175068, capacity_mw=1.00),

    WeatherSite(site_id="KR_BW_30", site_name="Jeongnamjin Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.82443205, longitude=126.8654796, capacity_mw=0.50),

    WeatherSite(site_id="KR_BW_31", site_name="Eco Village Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=36.58896029, longitude=126.3678004, capacity_mw=2.99),

    WeatherSite(site_id="KR_BW_32", site_name="November Sunlight",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.9122136, longitude=126.6908234, capacity_mw=0.06),

    WeatherSite(site_id="KR_BW_33", site_name="Age Sunlight",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=36.73053436, longitude=128.5184993, capacity_mw=0.10),

    WeatherSite(site_id="KR_BW_34", site_name="Dure Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.94241041, longitude=126.5885318, capacity_mw=0.99),

    WeatherSite(site_id="KR_BW_35", site_name="Saban Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.94617097, longitude=126.6175706, capacity_mw=1.00),

    WeatherSite(site_id="KR_BW_36", site_name="Sangmo 1st Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=33.21482386, longitude=126.2860715, capacity_mw=0.25),

    WeatherSite(site_id="KR_BW_37", site_name="Sangmo 2 Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=33.21616144, longitude=126.2854064, capacity_mw=0.45),

    WeatherSite(site_id="KR_BW_38", site_name="Jangseong Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=35.20704679, longitude=126.6594209, capacity_mw=0.28),

    WeatherSite(site_id="KR_BW_39", site_name="DH Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.87618971, longitude=126.6802665, capacity_mw=1.00),

    WeatherSite(site_id="KR_BW_40", site_name="Geumgok Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.94293287, longitude=126.6152996, capacity_mw=0.06),

    WeatherSite(site_id="KR_BW_41", site_name="Youngjin Solar Energy",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.61205029, longitude=126.6953568, capacity_mw=0.98),

    WeatherSite(site_id="KR_BW_42", site_name="Sunlight Solar",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.61216727, longitude=126.6964711, capacity_mw=0.98),

    WeatherSite(site_id="KR_BW_43", site_name="Same Sangtapchon Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.75733317, longitude=126.5047946, capacity_mw=0.10),

    WeatherSite(site_id="KR_BW_44", site_name="Dongil Sangtapchon Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.75769572, longitude=126.5045091, capacity_mw=0.10),

    WeatherSite(site_id="KR_BW_45", site_name="ChaoTaiYangGwang",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.40846632, longitude=126.1691827, capacity_mw=0.10),

    WeatherSite(site_id="KR_BW_46", site_name="July Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.40846632, longitude=126.1691827, capacity_mw=0.10),

    WeatherSite(site_id="KR_BW_47", site_name="May Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.40846632, longitude=126.1691827, capacity_mw=0.10),

    WeatherSite(site_id="KR_BW_48", site_name="Wolchulsan Bannam Solar Power",
                country="Korea", portfolio="Korea-Blackwood",
                latitude=34.92320403, longitude=126.6522834, capacity_mw=0.06),

    # ── Korea — Iceberg portfolio ──────────────────────────────
    WeatherSite(site_id="KR_IB_49", site_name="Imja Solar Power Plant",
                country="Korea", portfolio="Korea-Iceberg",
                latitude=35.100328, longitude=126.11161, capacity_mw=99.99),

    # ── Korea — Korean-Sroof portfolio ────────────────────────
    WeatherSite(site_id="KR_DG_ONS_00028", site_name="Samyang Food Miryang Plant Solar",
                country="Korea", portfolio="Korean-Sroof",
                latitude=35.49342237, longitude=128.7308213, capacity_mw=0.75),

    WeatherSite(site_id="KR_DG_OFS_00033", site_name="Sungjin Solar",
                country="Korea", portfolio="Korean-Sroof",
                latitude=37.21415168, longitude=126.8487724, capacity_mw=0.34),

    WeatherSite(site_id="KR_DG_OFS_00027", site_name="SK Youngjin SP Industrial Solar",
                country="Korea", portfolio="Korean-Sroof",
                latitude=36.89963, longitude=127.01151, capacity_mw=1.19),

    # ══════════════════════════════════════════════════════════
    #  JAPAN  (2 sites)
    # ══════════════════════════════════════════════════════════

    WeatherSite(site_id="JP-MINA", site_name="Minamata Solar",
                country="Japan", portfolio="JP Minamata",
                latitude=32.20117, longitude=130.43378, capacity_mw=28.25),

    WeatherSite(site_id="JP_DG_ONS_00107", site_name="J-Tekt Kagawa Solar (Carport)",
                country="Japan", portfolio="Japan-DG",
                latitude=34.21581714, longitude=134.411984, capacity_mw=2.00),

    # ══════════════════════════════════════════════════════════
    #  SINGAPORE  (1 site)
    # ══════════════════════════════════════════════════════════

    WeatherSite(site_id="SG_DG_ONS_00055", site_name="Matco Asia (Rooftop)",
                country="Singapore", portfolio="SG Matco Asia",
                latitude=1.32979, longitude=103.67577, capacity_mw=0.85),

    # ══════════════════════════════════════════════════════════
    #  TAIWAN  (4 sites — TW-Yunlin portfolio)
    # ══════════════════════════════════════════════════════════

    WeatherSite(site_id="TW1", site_name="Yuchang Energy High-Pressure Station (TW1)",
                country="Taiwan", portfolio="TW-Yunlin",
                latitude=23.68146759, longitude=120.1836868, capacity_mw=24.38),

    WeatherSite(site_id="TW2", site_name="Yuchang Energy High-Pressure Station (TW2)",
                country="Taiwan", portfolio="TW-Yunlin",
                latitude=23.67745236, longitude=120.184671, capacity_mw=10.00),

    WeatherSite(site_id="TW3", site_name="Yuchang Energy High-Pressure Station (TW3)",
                country="Taiwan", portfolio="TW-Yunlin",
                latitude=23.68520172, longitude=120.1836868, capacity_mw=0.20),

    WeatherSite(site_id="TW4", site_name="Yuchang Energy High-Pressure Station (TW4)",
                country="Taiwan", portfolio="TW-Yunlin",
                latitude=23.681468, longitude=120.183687, capacity_mw=3.24),
]
