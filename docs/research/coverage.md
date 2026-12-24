# Where the place file has holes

Written by `pipeline/build_places.py`; do not edit by hand. Named places: GeoNames of 24 December 2026 (CC BY 4.0). Buildings: GHSL R2023A, European Commission JRC (CC BY 4.0).

A **patch** is a separate group of buildings for 50 people or more, by the floor space per head of its country. It is **covered** if a named place stands within 1 km, or if it lies inside a town as large as its population needs. A **hole** is a square of a quarter degree with under 25 % of its patches covered (3 patches or more), or with patches and no named place at all. In a hole each uncovered patch became a settlement without a name (patches under 600 m apart count once). Patches are an estimate: in rich countries many are farms or works, not villages. Buildings go to the country the own map of this project gives them, so territories that map does not draw apart (31, such as Réunion) show no patches here and are counted with the country they belong to; Antarctica and Tokelau have none of 50 people.

All together: 3,754,801 patches, 68.1% covered; 14,495 of 102,751 inhabited squares are holes; 349,167 settlements without a name. Every hole, with its position: [holes.csv](coverage/holes.csv). A map for each country: `coverage/CODE.png`, linked below.

![World](coverage/world.png)

## Countries, most uncovered patches in holes first

| Code | Country | Named places | Added without name | Patches | Covered | Squares | Holes | Uncovered in holes | Where most (region of the nearest named place) |
|---|---|--:|--:|--:|--:|--:|--:|--:|---|
| [IND](coverage/IND.png) | India | 549,064 | 131,973 | 572,144 | 66% | 4,365 | 1,383 | 143,252 | Maharashtra 22,344; Rajasthan 20,362; West Bengal 15,028 |
| [TZA](coverage/TZA.png) | Tanzania | 7,758 | 25,021 | 38,736 | 18% | 986 | 738 | 27,048 | Tabora 3,859; Shinyanga 2,095; Simiyu 1,756 |
| [CHN](coverage/CHN.png) | China | 899,882 | 23,918 | 805,449 | 75% | 9,559 | 1,056 | 25,131 | Inner Mongolia 19,300; Xinjiang 1,652; Qinghai 829 |
| [USA](coverage/USA.png) | United States | 183,980 | 19,609 | 243,454 | 50% | 9,033 | 1,082 | 20,902 | Texas 4,069; Florida 2,339; Georgia 1,166 |
| [UGA](coverage/UGA.png) | Uganda | 11,455 | 13,493 | 33,644 | 33% | 296 | 165 | 15,034 | Northern Region 5,695; Western Region 5,158; Eastern Region 2,207 |
| [NGA](coverage/NGA.png) | Nigeria | 61,350 | 11,591 | 70,166 | 52% | 1,185 | 272 | 12,185 | Jigawa State 1,391; Kano State 1,277; Benue State 1,074 |
| [IDN](coverage/IDN.png) | Indonesia | 257,597 | 10,976 | 123,038 | 79% | 2,605 | 659 | 11,762 | South Sumatra 1,759; South Kalimantan 1,528; Lampung 1,320 |
| [ZAF](coverage/ZAF.png) | South Africa | 13,529 | 7,898 | 34,820 | 41% | 1,205 | 399 | 8,249 | KwaZulu-Natal 3,839; Limpopo 1,073; Eastern Cape 975 |
| [KEN](coverage/KEN.png) | Kenya | 6,956 | 7,021 | 28,918 | 35% | 516 | 232 | 7,735 | Machakos County 765; Trans Nzoia 480; Nakuru County 470 |
| [COD](coverage/COD.png) | Democratic Republic of the Congo | 37,158 | 6,098 | 33,735 | 45% | 2,418 | 479 | 6,409 | Ituri 1,191; North Kivu 710; Bas-Congo 437 |
| [SAU](coverage/SAU.png) | Saudi Arabia | 5,113 | 5,791 | 16,688 | 37% | 1,062 | 582 | 6,050 | Riyadh Region 1,103; no region given 1,027; Eastern Province 999 |
| [BRA](coverage/BRA.png) | Brazil | 72,385 | 5,666 | 73,794 | 57% | 5,719 | 912 | 5,960 | Mato Grosso 916; Rio Grande do Sul 871; São Paulo 770 |
| [ZWE](coverage/ZWE.png) | Zimbabwe | 2,101 | 5,548 | 8,412 | 18% | 449 | 361 | 5,924 | Mashonaland West 1,216; Mashonaland Central 927; Mashonaland East Province 818 |
| [ETH](coverage/ETH.png) | Ethiopia | 11,114 | 5,053 | 14,381 | 33% | 1,057 | 422 | 5,241 | Oromiya 2,407; Amhara 1,354; Central Ethiopia Regional State 333 |
| [MWI](coverage/MWI.png) | Malawi | 7,980 | 4,475 | 16,391 | 42% | 148 | 43 | 4,974 | Southern Region 3,417; Central Region 1,314; Zambezia Province 138 |
| [MOZ](coverage/MOZ.png) | Mozambique | 22,676 | 4,569 | 14,226 | 34% | 832 | 235 | 4,848 | Tete 1,386; Nampula 1,175; Zambezia Province 1,064 |
| [ZMB](coverage/ZMB.png) | Zambia | 13,045 | 3,756 | 11,913 | 35% | 776 | 339 | 3,949 | Northern Province 788; Luapula Province 576; Southern Province 454 |
| [BGD](coverage/BGD.png) | Bangladesh | 49,059 | 3,502 | 33,499 | 72% | 211 | 33 | 3,869 | Rajshahi Division 1,809; Sylhet Division 749; Chittagong 453 |
| [JPN](coverage/JPN.png) | Japan | 50,767 | 3,323 | 58,591 | 61% | 897 | 76 | 3,582 | Ibaraki 674; Iwate 378; Tochigi 333 |
| [GIN](coverage/GIN.png) | Guinea | 6,810 | 3,342 | 9,668 | 39% | 326 | 86 | 3,561 | Labé Region 1,360; Mamou Region 1,047; Kindia 469 |
| [SDN](coverage/SDN.png) | Sudan | 7,881 | 3,408 | 11,569 | 42% | 869 | 397 | 3,545 | North Kordofan 818; West Kordofan 412; Sennar 377 |
| [DZA](coverage/DZA.png) | Algeria | 8,312 | 3,247 | 19,308 | 44% | 730 | 300 | 3,524 | Bouira 397; Sétif 271; Mila 234 |
| [TUN](coverage/TUN.png) | Tunisia | 2,222 | 2,895 | 7,238 | 29% | 198 | 94 | 3,045 | Mahdia Governorate 554; Kairouan 429; Sidi Bouzid Governorate 379 |
| [CIV](coverage/CIV.png) | Ivory Coast | 12,072 | 2,403 | 14,536 | 55% | 426 | 69 | 2,461 | Bas-Sassandra District 945; Montagnes 402; Sassandra-Marahoue 367 |
| [LBY](coverage/LBY.png) | Libya | 906 | 1,984 | 4,965 | 31% | 266 | 136 | 2,098 | Tripoli 549; Al Jafarah 337; An Nuqat al Khams 232 |
| [AGO](coverage/AGO.png) | Angola | 17,139 | 1,976 | 12,081 | 55% | 912 | 154 | 2,065 | Bíe 419; Kwanza Sul 342; Huíla 304 |
| [RUS](coverage/RUS.png) | Russia | 192,161 | 1,875 | 84,515 | 68% | 8,428 | 509 | 1,981 | Khanty-Mansia 413; Yamalo-Nenets 203; Irkutsk Oblast 130 |
| [EGY](coverage/EGY.png) | Egypt | 12,079 | 1,800 | 23,657 | 64% | 339 | 170 | 1,965 | Matruh 370; Beheira 315; Ismailia 301 |
| [CMR](coverage/CMR.png) | Cameroon | 14,369 | 1,738 | 14,850 | 57% | 531 | 103 | 1,862 | North-West 753; West 273; Adamaoua 198 |
| [BEN](coverage/BEN.png) | Benin | 3,760 | 1,702 | 7,391 | 38% | 146 | 35 | 1,845 | Atlantique 517; Zou 382; Collines 226 |
| [CAN](coverage/CAN.png) | Canada | 22,173 | 1,740 | 21,797 | 53% | 2,332 | 405 | 1,832 | Alberta 540; Ontario 451; Quebec 246 |
| [VNM](coverage/VNM.png) | Vietnam | 41,501 | 1,502 | 46,699 | 64% | 516 | 38 | 1,601 | Ca Mau 700; An Giang 405; Dong Nai 141 |
| [GHA](coverage/GHA.png) | Ghana | 15,965 | 1,079 | 14,776 | 63% | 317 | 52 | 1,111 | Oti 320; Northern 300; Eastern 172 |
| [CHL](coverage/CHL.png) | Chile | 6,934 | 984 | 9,318 | 48% | 487 | 67 | 1,092 | Maule Region 384; Santiago Metropolitan 248; Los Lagos Region 85 |
| [ARG](coverage/ARG.png) | Argentina | 14,855 | 1,031 | 16,010 | 55% | 1,792 | 152 | 1,089 | Buenos Aires 409; Entre Rios 201; Mendoza 103 |
| [LSO](coverage/LSO.png) | Lesotho | 401 | 921 | 1,952 | 23% | 48 | 33 | 982 | no region given 557; Leribe 109; Thaba-Tseka 55 |
| [MYS](coverage/MYS.png) | Malaysia | 21,658 | 920 | 17,125 | 68% | 469 | 88 | 961 | Sabah 604; Sarawak 235; Pahang 58 |
| [UZB](coverage/UZB.png) | Uzbekistan | 8,000 | 854 | 17,765 | 56% | 337 | 42 | 891 | Karakalpakstan 465; no region given 82; Tashkent Region 80 |
| [ARE](coverage/ARE.png) | United Arab Emirates | 2,401 | 688 | 3,591 | 55% | 101 | 39 | 734 | Abu Dhabi 453; Ras Al Khaimah 102; Dubai 71 |
| [AUS](coverage/AUS.png) | Australia | 19,206 | 685 | 16,704 | 64% | 1,526 | 153 | 724 | Queensland 212; New South Wales 174; Victoria 169 |
| [BOL](coverage/BOL.png) | Bolivia | 25,772 | 632 | 4,981 | 63% | 642 | 55 | 666 | Cochabamba 327; Santa Cruz Department 261; Beni Department 28 |
| [TKM](coverage/TKM.png) | Turkmenistan | 1,430 | 623 | 3,490 | 41% | 236 | 65 | 647 | no region given 294; Dasoguz 203; Balkan 58 |
| [PER](coverage/PER.png) | Peru | 47,455 | 606 | 11,062 | 76% | 926 | 72 | 640 | Cuzco Department 240; Cajamarca Department 108; San Martín Department 76 |
| [ESP](coverage/ESP.png) | Spain | 30,676 | 566 | 26,213 | 64% | 963 | 26 | 593 | Andalusia 378; Valencia 88; Castille-La Mancha 45 |
| [HND](coverage/HND.png) | Honduras | 12,966 | 473 | 6,746 | 57% | 150 | 29 | 506 | Olancho Department 161; Colón Department 133; El Paraíso Department 79 |
| [KWT](coverage/KWT.png) | Kuwait | 127 | 448 | 970 | 33% | 25 | 20 | 491 | no region given 360; Al Jahra Governorate 52; Al Aḩmadī 47 |
| [BFA](coverage/BFA.png) | Burkina Faso | 10,426 | 447 | 12,684 | 58% | 344 | 21 | 466 | Cascades Region 109; Hauts-Bassins 93; Centre-Est 87 |
| [KAZ](coverage/KAZ.png) | Kazakhstan | 13,485 | 447 | 11,700 | 66% | 1,945 | 113 | 461 | Mangystau 103; Atyrau Oblisi 89; Aktobe 57 |
| [PHL](coverage/PHL.png) | Philippines | 44,370 | 438 | 27,616 | 78% | 697 | 45 | 456 | Davao Region 132; Soccsksargen 95; Mimaropa 52 |
| [PRY](coverage/PRY.png) | Paraguay | 6,839 | 428 | 3,068 | 51% | 288 | 56 | 443 | Alto Paraná Department 91; Boquerón Department 69; Itapúa 51 |
| [BWA](coverage/BWA.png) | Botswana | 1,819 | 366 | 1,905 | 36% | 247 | 92 | 391 | Central 87; no region given 69; North-West 48 |
| [MNG](coverage/MNG.png) | Mongolia | 1,535 | 339 | 1,050 | 43% | 338 | 104 | 373 | Ulaanbaatar 151; Ömnögovĭ 59; Central Aimak 32 |
| [IRN](coverage/IRN.png) | Iran | 76,973 | 350 | 34,990 | 82% | 1,860 | 83 | 371 | Qom Province 66; Sistan and Baluchestan 60; Isfahan 50 |
| [ECU](coverage/ECU.png) | Ecuador | 11,457 | 345 | 6,157 | 65% | 260 | 26 | 365 | Manabí 191; Los Ríos 59; Guayas 21 |
| [TCD](coverage/TCD.png) | Chad | 12,275 | 354 | 5,196 | 58% | 487 | 50 | 360 | Wadi Fira 85; Lac 77; Chari-Baguirmi 63 |
| [COL](coverage/COL.png) | Colombia | 35,933 | 304 | 10,155 | 71% | 813 | 80 | 314 | Meta Department 109; Casanare Department 26; Chocó 21 |
| [MLI](coverage/MLI.png) | Mali | 15,914 | 279 | 15,085 | 75% | 668 | 45 | 285 | no region given 139; Ségou 57; Gao 19 |
| [TJK](coverage/TJK.png) | Tajikistan | 2,763 | 248 | 4,439 | 54% | 147 | 11 | 267 | Khatlon Province 138; Republican Subordination 75; Sughd 34 |
| [PAK](coverage/PAK.png) | Pakistan | 149,349 | 250 | 81,881 | 90% | 894 | 39 | 262 | Balochistan 140; Punjab 88; Rajasthan 18 |
| [GBR](coverage/GBR.png) | United Kingdom | 43,707 | 222 | 33,230 | 81% | 612 | 8 | 239 | Northern Ireland 232; Scotland 7 |
| [MDG](coverage/MDG.png) | Madagascar | 24,173 | 225 | 12,929 | 51% | 793 | 33 | 232 | Analanjirofo 47; Sofia 27; Alaotra Mangoro 26 |
| [IRQ](coverage/IRQ.png) | Iraq | 22,448 | 211 | 9,779 | 76% | 331 | 41 | 226 | Basra 69; Anbar 49; Diyala 28 |
| [RWA](coverage/RWA.png) | Rwanda | 10,259 | 216 | 8,591 | 83% | 34 | 2 | 225 | Eastern Province 214; Kagera 9; Western Region 2 |
| [OMN](coverage/OMN.png) | Oman | 5,950 | 208 | 3,638 | 59% | 225 | 53 | 217 | Dhofar 73; Al Wusta Governorate 55; Ad Dhahirah 41 |
| [VEN](coverage/VEN.png) | Venezuela | 25,525 | 200 | 8,973 | 74% | 519 | 27 | 211 | Anzoátegui 77; Bolívar 46; Guárico 40 |
| [NAM](coverage/NAM.png) | Namibia | 2,909 | 197 | 1,375 | 50% | 288 | 66 | 204 | Khomas Region 59; Karas Region 31; Oshikoto Region 31 |
| [NPL](coverage/NPL.png) | Nepal | 87,921 | 162 | 13,309 | 94% | 183 | 0 | 180 | Lumbini Province 48; Bihar 44; Uttar Pradesh 42 |
| [CAF](coverage/CAF.png) | Central African Republic | 5,694 | 157 | 2,853 | 62% | 410 | 44 | 162 | Nana-Mambéré 29; Vakaga 24; Basse-Kotto 18 |
| [GTM](coverage/GTM.png) | Guatemala | 16,979 | 146 | 11,223 | 85% | 145 | 4 | 148 | Escuintla 116; Suchitepeque 20; Petén 12 |
| [UKR](coverage/UKR.png) | Ukraine | 33,341 | 135 | 26,655 | 66% | 1,139 | 11 | 143 | Zaporizhzhia 42; Luhansk 22; Kirovohrad 20 |
| [GUY](coverage/GUY.png) | Guyana | 907 | 131 | 616 | 51% | 41 | 7 | 142 | Wanica District 83; Commewijne District 15; Saramacca District 14 |
| [LKA](coverage/LKA.png) | Sri Lanka | 17,838 | 125 | 7,724 | 78% | 111 | 3 | 139 | Northern Province 103; Eastern Province 21; North Central Province 13 |
| [NZL](coverage/NZL.png) | New Zealand | 3,037 | 124 | 2,504 | 65% | 255 | 24 | 138 | Bay of Plenty 33; Waikato Region 29; Otago 14 |
| [ERI](coverage/ERI.png) | Eritrea | 1,367 | 124 | 1,212 | 55% | 95 | 29 | 132 | Gash-Barka 95; Northern Red Sea 14; Tigray 9 |
| [TUR](coverage/TUR.png) | Turkey | 54,856 | 122 | 35,422 | 74% | 1,360 | 13 | 131 | Antalya 54; Ankara 32; İzmir Province 11 |
| [NER](coverage/NER.png) | Niger | 13,064 | 123 | 10,545 | 72% | 439 | 36 | 126 | Zinder Region 39; Agadez 29; Tahoua Region 28 |
| [SDS](coverage/SDS.png) | South Sudan | 5,309 | 116 | 771 | 51% | 178 | 24 | 124 | Upper Nile 28; Unity 22; Central Equatoria 17 |
| [ITA](coverage/ITA.png) | Italy | 62,843 | 113 | 38,694 | 82% | 663 | 6 | 121 | Sicily 111; Campania 7; Lazio 3 |
| [KHM](coverage/KHM.png) | Cambodia | 11,215 | 114 | 10,813 | 71% | 215 | 19 | 118 | Stung Treng 22; Kratie 20; Siem Reap 19 |
| [TGO](coverage/TGO.png) | Togo | 4,218 | 114 | 4,282 | 61% | 74 | 5 | 116 | no region given 103; Plateaux 10; Northern 3 |
| [GAB](coverage/GAB.png) | Gabon | 3,936 | 97 | 1,110 | 58% | 177 | 26 | 106 | Ogooué-Maritime 35; Haut-Ogooué 24; Nyanga 13 |
| [SUR](coverage/SUR.png) | Suriname | 527 | 82 | 266 | 40% | 10 | 2 | 99 | Wanica District 42; Saramacca District 17; Nickerie District 14 |
| [MRT](coverage/MRT.png) | Mauritania | 7,635 | 91 | 1,786 | 81% | 275 | 28 | 98 | Brakna 43; Assaba 18; Trarza 13 |
| [PNG](coverage/PNG.png) | Papua New Guinea | 11,546 | 88 | 1,657 | 55% | 337 | 20 | 94 | Morobe Province 24; East New Britain Province 15; West New Britain Province 12 |
| [SWZ](coverage/SWZ.png) | Eswatini | 703 | 91 | 1,056 | 38% | 25 | 5 | 94 | Manzini Region 54; Shiselweni 22; Lubombo Region 11 |
| [NIC](coverage/NIC.png) | Nicaragua | 2,630 | 91 | 2,424 | 52% | 153 | 17 | 93 | North Caribbean Coast 33; Jinotega Department 24; South Caribbean Coast 18 |
| [BTN](coverage/BTN.png) | Bhutan | 253 | 84 | 211 | 28% | 33 | 9 | 92 | no region given 32; Sarpang District 16; Assam 10 |
| [AFG](coverage/AFG.png) | Afghanistan | 31,511 | 81 | 5,776 | 76% | 351 | 18 | 86 | Nimroz 20; Kandahar 17; Kunduz 17 |
| [SOM](coverage/SOM.png) | Somalia | 3,833 | 79 | 1,189 | 69% | 347 | 38 | 81 | Mudug 16; Bari 13; Nugaal 12 |
| [BLZ](coverage/BLZ.png) | Belize | 522 | 73 | 434 | 53% | 30 | 5 | 79 | Orange Walk District 34; Belize District 28; Corozal District 16 |
| [COG](coverage/COG.png) | Republic of the Congo | 5,781 | 71 | 1,927 | 68% | 286 | 22 | 74 | Likouala 20; Équateur 15; Niari 14 |
| [MMR](coverage/MMR.png) | Myanmar | 54,629 | 70 | 18,515 | 80% | 749 | 7 | 74 | Sagaing Region 62; Shan State 7; Kachin State 3 |
| [MAR](coverage/MAR.png) | Morocco | 46,879 | 67 | 8,414 | 83% | 471 | 15 | 69 | Oriental 29; Beni Mellal-Khenifra 10; Fes-Meknes 9 |
| [AZE](coverage/AZE.png) | Azerbaijan | 5,067 | 57 | 4,514 | 76% | 140 | 4 | 59 | Baki 36; Yevlax 10; Oğuz 7 |
| [SYR](coverage/SYR.png) | Syria | 11,600 | 52 | 8,506 | 75% | 196 | 13 | 58 | Deir ez-Zor 39; Homs 12; Rif-dimashq 4 |
| [CUB](coverage/CUB.png) | Cuba | 16,061 | 54 | 3,987 | 86% | 213 | 9 | 57 | Ciego de Ávila Province 24; Guantánamo Province 17; Villa Clara Province 11 |
| [SEN](coverage/SEN.png) | Senegal | 11,791 | 56 | 9,084 | 78% | 265 | 10 | 57 | Saint-Louis 22; Kolda 18; Ziguinchor 7 |
| [JOR](coverage/JOR.png) | Jordan | 1,753 | 51 | 2,004 | 70% | 55 | 13 | 52 | Amman 15; Mafraq 10; Karak 7 |
| [NOR](coverage/NOR.png) | Norway | 13,804 | 49 | 3,779 | 74% | 473 | 10 | 51 | Vestland 13; Nordland 12; Telemark 7 |
| [PRT](coverage/PRT.png) | Portugal | 16,610 | 40 | 9,868 | 83% | 192 | 2 | 42 | Beja 24; Setúbal 18 |
| [YEM](coverage/YEM.png) | Yemen | 81,206 | 39 | 2,539 | 83% | 239 | 15 | 41 | Muhafazat Hadramaout 16; Shabwah 8; Najran Region 6 |
| [SWE](coverage/SWE.png) | Sweden | 28,468 | 37 | 6,334 | 72% | 637 | 8 | 37 | Norrbotten 11; Gotland 7; Östergötland 5 |
| [LAO](coverage/LAO.png) | Laos | 13,336 | 27 | 6,037 | 78% | 290 | 4 | 28 | Attapu 13; Xiagnabouli 7; Khammouane Province 4 |
| [BHR](coverage/BHR.png) | Bahrain | 123 | 25 | 296 | 60% | 5 | 2 | 27 | Southern Governorate 27 |
| [KGZ](coverage/KGZ.png) | Kyrgyzstan | 2,512 | 25 | 3,575 | 68% | 187 | 4 | 25 | Issyk-Kul 24; Xinjiang 1 |
| [MDV](coverage/MDV.png) | Maldives | 119 | 24 | 119 | 41% | 46 | 11 | 25 | Noonu Atoll 7; Shaviyani Atholhu 6; Gaafu Dhaalu Atoll 5 |
| [URY](coverage/URY.png) | Uruguay | 1,088 | 25 | 1,415 | 56% | 161 | 6 | 25 | Tacuarembó Department 9; Río Negro Department 6; Rivera Department 6 |
| [ISR](coverage/ISR.png) | Israel | 1,684 | 21 | 2,816 | 77% | 41 | 5 | 24 | Southern District 24 |
| [QAT](coverage/QAT.png) | Qatar | 261 | 22 | 245 | 71% | 1 | 0 | 23 | Baladiyat ar Rayyan 23 |
| [SOL](coverage/SOL.png) | Somaliland | 676 | 20 | 325 | 68% | 124 | 10 | 20 | Togdheer 7; Sanaag 5; Djibouti 4 |
| [GNQ](coverage/GNQ.png) | Equatorial Guinea | 2,048 | 16 | 774 | 65% | 44 | 2 | 16 | no region given 11; Bioko Norte 5 |
| [FIN](coverage/FIN.png) | Finland | 29,197 | 13 | 4,016 | 85% | 477 | 5 | 15 | North Ostrobothnia 12; Kymenlaakso 2; Lapland 1 |
| [NCL](coverage/NCL.png) | New Caledonia | 740 | 15 | 234 | 70% | 43 | 2 | 15 | North Province 12; South Province 3 |
| [MEX](coverage/MEX.png) | Mexico | 300,295 | 14 | 70,554 | 92% | 2,326 | 5 | 14 | Nuevo León 5; Chihuahua 4; Nayarit 2 |
| [CYP](coverage/CYP.png) | Cyprus | 752 | 12 | 883 | 63% | 27 | 2 | 13 | Ammochostos 13 |
| [BGR](coverage/BGR.png) | Bulgaria | 7,152 | 10 | 5,471 | 74% | 200 | 2 | 10 | Lovech 7; Blagoevgrad 3 |
| [ISL](coverage/ISL.png) | Iceland | 117 | 9 | 215 | 54% | 53 | 8 | 10 | West 5; Capital Region 2; South 1 |
| [IRL](coverage/IRL.png) | Ireland | 12,187 | 8 | 2,925 | 71% | 174 | 1 | 9 | Connacht 8; Leinster 1 |
| [TTO](coverage/TTO.png) | Trinidad and Tobago | 460 | 9 | 916 | 55% | 18 | 2 | 9 | Mayaro 9 |
| [KIR](coverage/KIR.png) | Kiribati | 192 | 8 | 71 | 68% | 31 | 3 | 8 | Kwajalein Atoll 8 |
| [BDI](coverage/BDI.png) | Burundi | 6,977 | 6 | 4,105 | 74% | 35 | 0 | 7 | Cankuzo 6; Kigoma 1 |
| [CRI](coverage/CRI.png) | Costa Rica | 5,782 | 6 | 3,393 | 78% | 76 | 1 | 7 | Puntarenas Province 7 |
| [DJI](coverage/DJI.png) | Djibouti | 70 | 7 | 105 | 74% | 14 | 2 | 7 | Tadjourah 4; Djibouti 3 |
| [GRL](coverage/GRL.png) | Greenland | 204 | 6 | 27 | 67% | 17 | 4 | 6 | no region given 5; Newfoundland and Labrador 1 |
| [GNB](coverage/GNB.png) | Guinea-Bissau | 3,889 | 4 | 1,809 | 81% | 57 | 1 | 4 | no region given 4 |
| [LBR](coverage/LBR.png) | Liberia | 6,323 | 4 | 2,935 | 79% | 134 | 1 | 4 | Sinoe County 4 |
| [MNE](coverage/MNE.png) | Montenegro | 4,015 | 4 | 340 | 87% | 23 | 1 | 4 | Rožaje Municipality 4 |
| [SAH](coverage/SAH.png) | Western Sahara | 49 | 4 | 7 | 29% | 6 | 3 | 4 | no region given 3; no region given 1 |
| [TCA](coverage/TCA.png) | Turks and Caicos Islands | 41 | 4 | 54 | 54% | 9 | 3 | 4 | no region given 4 |
| [BHS](coverage/BHS.png) | Bahamas | 353 | 3 | 290 | 53% | 43 | 3 | 3 | New Providence 1; South Abaco 1; Hope Town 1 |
| [FRA](coverage/FRA.png) | France | 81,440 | 3 | 58,408 | 79% | 1,146 | 3 | 3 | New Aquitaine 2; Occitanie 1 |
| [LVA](coverage/LVA.png) | Latvia | 7,745 | 3 | 1,426 | 76% | 147 | 2 | 3 | Valka 3 |
| [NIU](coverage/NIU.png) | Niue | 50 | 3 | 159 | 76% | 38 | 3 | 3 | Îles du Vent 1; Leeward Islands 1; Tuamotu-Gambier Islands 1 |
| [SLB](coverage/SLB.png) | Solomon Islands | 2,549 | 3 | 235 | 81% | 56 | 2 | 3 | Central Province 3 |
| [BRN](coverage/BRN.png) | Brunei | 365 | 2 | 420 | 70% | 9 | 1 | 2 | Brunei-Muara District 2 |
| [GEO](coverage/GEO.png) | Georgia | 5,373 | 2 | 2,419 | 75% | 103 | 1 | 2 | Abkhazia 2 |
| [SGS](coverage/SGS.png) | South Georgia and the South Sandwich Islands | 3 | 2 | 2 | 0% | 1 | 1 | 2 | no region given 2 |
| [SYC](coverage/SYC.png) | Seychelles | 52 | 2 | 67 | 58% | 10 | 3 | 2 | Les Mamelles 1; La Digue and Inner Islands 1 |
| [TWN](coverage/TWN.png) | Taiwan | 16,101 | 2 | 7,307 | 95% | 97 | 2 | 2 | Taiwan 1; Okinawa 1 |
| [BEL](coverage/BEL.png) | Belgium | 12,667 | 1 | 9,116 | 91% | 66 | 1 | 1 | Flanders 1 |
| [COM](coverage/COM.png) | Comoros | 394 | 1 | 205 | 78% | 9 | 1 | 1 | Grande Comore 1 |
| [DNK](coverage/DNK.png) | Denmark | 7,318 | 1 | 4,794 | 75% | 150 | 1 | 1 | Zealand 1 |
| [EST](coverage/EST.png) | Estonia | 7,089 | 1 | 1,050 | 82% | 112 | 0 | 1 | Valgamaa 1 |
| [FJI](coverage/FJI.png) | Fiji | 2,241 | 1 | 770 | 77% | 62 | 1 | 1 | Western 1 |
| [GUM](coverage/GUM.png) | Guam | 127 | 1 | 157 | 76% | 10 | 1 | 1 | no region given 1 |
| [LCA](coverage/LCA.png) | Saint Lucia | 337 | 1 | 128 | 94% | 5 | 1 | 1 | Castries 1 |
| [MNP](coverage/MNP.png) | Northern Mariana Islands | 48 | 1 | 47 | 83% | 5 | 1 | 1 | Northern Islands 1 |
| [SLV](coverage/SLV.png) | El Salvador | 4,889 | 1 | 3,702 | 68% | 37 | 1 | 1 | La Libertad Department 1 |
| [THA](coverage/THA.png) | Thailand | 87,255 | 1 | 70,502 | 86% | 733 | 1 | 1 | Phuket 1 |
| [TLS](coverage/TLS.png) | Timor Leste | 3,419 | 1 | 708 | 87% | 62 | 1 | 1 | Maluku 1 |
| [ABW](coverage/ABW.png) | Aruba | 172 | 0 | 80 | 96% | 4 | 0 | 0 |  |
| AIA | Anguilla | 45 | 0 | 0 |  | 0 | 0 | 0 |  |
| ALA | Aland Islands | 338 | 0 | 0 |  | 0 | 0 | 0 |  |
| [ALB](coverage/ALB.png) | Albania | 4,436 | 0 | 1,862 | 85% | 62 | 0 | 0 |  |
| [AND](coverage/AND.png) | Andorra | 72 | 0 | 21 | 95% | 2 | 0 | 0 |  |
| ANT | Netherlands Antilles | 0 | 0 | 0 |  | 0 | 0 | 0 |  |
| [ARM](coverage/ARM.png) | Armenia | 1,401 | 0 | 1,178 | 84% | 52 | 0 | 0 |  |
| [ASM](coverage/ASM.png) | American Samoa | 127 | 0 | 43 | 95% | 2 | 0 | 0 |  |
| ATA | Antarctica | 32 | 0 | 0 |  | 0 | 0 | 0 |  |
| [ATF](coverage/ATF.png) | French Southern Territories | 3 | 0 | 1 | 100% | 1 | 0 | 0 |  |
| [ATG](coverage/ATG.png) | Antigua and Barbuda | 190 | 0 | 31 | 90% | 1 | 0 | 0 |  |
| [AUT](coverage/AUT.png) | Austria | 20,907 | 0 | 8,269 | 91% | 162 | 0 | 0 |  |
| BES | Bonaire, Saint Eustatius and Saba  | 119 | 0 | 0 |  | 0 | 0 | 0 |  |
| [BIH](coverage/BIH.png) | Bosnia and Herzegovina | 21,416 | 0 | 2,349 | 93% | 90 | 0 | 0 |  |
| BLM | Saint Barthelemy | 29 | 0 | 0 |  | 0 | 0 | 0 |  |
| [BLR](coverage/BLR.png) | Belarus | 25,565 | 0 | 7,761 | 75% | 442 | 0 | 0 |  |
| [BMU](coverage/BMU.png) | Bermuda | 31 | 0 | 41 | 73% | 2 | 0 | 0 |  |
| [BRB](coverage/BRB.png) | Barbados | 587 | 0 | 224 | 100% | 3 | 0 | 0 |  |
| BVT | Bouvet Island | 0 | 0 | 0 |  | 0 | 0 | 0 |  |
| CCK | Cocos Islands | 2 | 0 | 0 |  | 0 | 0 | 0 |  |
| [CHE](coverage/CHE.png) | Switzerland | 13,185 | 0 | 5,321 | 91% | 77 | 0 | 0 |  |
| [COK](coverage/COK.png) | Cook Islands | 56 | 0 | 1 | 100% | 1 | 0 | 0 |  |
| [CPV](coverage/CPV.png) | Cabo Verde | 2,846 | 0 | 232 | 96% | 23 | 0 | 0 |  |
| [CUW](coverage/CUW.png) | Curacao | 100 | 0 | 138 | 82% | 5 | 0 | 0 |  |
| CXR | Christmas Island | 6 | 0 | 0 |  | 0 | 0 | 0 |  |
| [CYM](coverage/CYM.png) | Cayman Islands | 80 | 0 | 60 | 85% | 2 | 0 | 0 |  |
| [CYN](coverage/CYN.png) | Northern Cyprus | 55 | 0 | 106 | 53% | 2 | 0 | 0 |  |
| [CZE](coverage/CZE.png) | Czechia | 16,627 | 0 | 12,685 | 89% | 159 | 0 | 0 |  |
| [DEU](coverage/DEU.png) | Germany | 82,356 | 0 | 66,114 | 89% | 768 | 1 | 0 |  |
| [DMA](coverage/DMA.png) | Dominica | 132 | 0 | 60 | 95% | 5 | 0 | 0 |  |
| [DOM](coverage/DOM.png) | Dominican Republic | 7,938 | 0 | 4,071 | 80% | 85 | 0 | 0 |  |
| [FLK](coverage/FLK.png) | Falkland Islands | 57 | 0 | 1 | 100% | 1 | 0 | 0 |  |
| [FRO](coverage/FRO.png) | Faroe Islands | 182 | 0 | 1 | 0% | 1 | 0 | 0 |  |
| [FSM](coverage/FSM.png) | Micronesia | 466 | 0 | 8 | 62% | 1 | 0 | 0 |  |
| GGY | Guernsey | 262 | 0 | 0 |  | 0 | 0 | 0 |  |
| [GIB](coverage/GIB.png) | Gibraltar | 10 | 0 | 55 | 82% | 1 | 0 | 0 |  |
| GLP | Guadeloupe | 1,579 | 0 | 0 |  | 0 | 0 | 0 |  |
| [GMB](coverage/GMB.png) | Gambia | 2,015 | 0 | 1,215 | 90% | 19 | 0 | 0 |  |
| [GRC](coverage/GRC.png) | Greece | 14,998 | 0 | 7,326 | 76% | 326 | 0 | 0 |  |
| [GRD](coverage/GRD.png) | Grenada | 300 | 0 | 118 | 92% | 6 | 0 | 0 |  |
| GUF | French Guiana | 671 | 0 | 0 |  | 0 | 0 | 0 |  |
| [HKG](coverage/HKG.png) | Hong Kong | 1,341 | 0 | 172 | 100% | 3 | 0 | 0 |  |
| HMD | Heard Island and McDonald Islands | 0 | 0 | 0 |  | 0 | 0 | 0 |  |
| [HRV](coverage/HRV.png) | Croatia | 11,530 | 0 | 3,583 | 83% | 128 | 0 | 0 |  |
| [HTI](coverage/HTI.png) | Haiti | 10,945 | 0 | 1,861 | 91% | 64 | 0 | 0 |  |
| [HUN](coverage/HUN.png) | Hungary | 16,014 | 0 | 7,665 | 72% | 178 | 0 | 0 |  |
| [IMN](coverage/IMN.png) | Isle of Man | 44 | 0 | 53 | 66% | 5 | 0 | 0 |  |
| IOT | British Indian Ocean Territory | 3 | 0 | 0 |  | 0 | 0 | 0 |  |
| [JAM](coverage/JAM.png) | Jamaica | 3,639 | 0 | 1,924 | 86% | 27 | 0 | 0 |  |
| JEY | Jersey | 85 | 0 | 0 |  | 0 | 0 | 0 |  |
| [KNA](coverage/KNA.png) | Saint Kitts and Nevis | 129 | 0 | 125 | 91% | 11 | 0 | 0 |  |
| [KOR](coverage/KOR.png) | South Korea | 62,729 | 0 | 26,033 | 91% | 214 | 0 | 0 |  |
| [KOS](coverage/KOS.png) | Kosovo | 2,598 | 0 | 1,207 | 89% | 20 | 0 | 0 |  |
| [LBN](coverage/LBN.png) | Lebanon | 3,712 | 0 | 2,194 | 82% | 20 | 0 | 0 |  |
| [LIE](coverage/LIE.png) | Liechtenstein | 361 | 0 | 61 | 92% | 1 | 0 | 0 |  |
| [LTU](coverage/LTU.png) | Lithuania | 20,759 | 0 | 2,669 | 89% | 150 | 0 | 0 |  |
| [LUX](coverage/LUX.png) | Luxembourg | 692 | 0 | 558 | 88% | 5 | 0 | 0 |  |
| [MAC](coverage/MAC.png) | Macao | 9 | 0 | 143 | 94% | 1 | 0 | 0 |  |
| MAF | Saint Martin | 62 | 0 | 0 |  | 0 | 0 | 0 |  |
| [MCO](coverage/MCO.png) | Monaco | 14 | 0 | 52 | 87% | 1 | 0 | 0 |  |
| [MDA](coverage/MDA.png) | Moldova | 1,815 | 0 | 2,475 | 75% | 61 | 0 | 0 |  |
| [MHL](coverage/MHL.png) | Marshall Islands | 111 | 0 | 10 | 60% | 1 | 0 | 0 |  |
| [MKD](coverage/MKD.png) | North Macedonia | 2,633 | 0 | 1,240 | 86% | 45 | 0 | 0 |  |
| [MLT](coverage/MLT.png) | Malta | 287 | 0 | 149 | 91% | 4 | 0 | 0 |  |
| MSR | Montserrat | 60 | 0 | 0 |  | 0 | 0 | 0 |  |
| MTQ | Martinique | 1,294 | 0 | 0 |  | 0 | 0 | 0 |  |
| [MUS](coverage/MUS.png) | Mauritius | 560 | 0 | 532 | 84% | 10 | 0 | 0 |  |
| MYT | Mayotte | 156 | 0 | 0 |  | 0 | 0 | 0 |  |
| NFK | Norfolk Island | 4 | 0 | 0 |  | 0 | 0 | 0 |  |
| [NLD](coverage/NLD.png) | The Netherlands | 7,791 | 0 | 9,385 | 77% | 90 | 0 | 0 |  |
| NRU | Nauru | 15 | 0 | 0 |  | 0 | 0 | 0 |  |
| [PAN](coverage/PAN.png) | Panama | 13,238 | 0 | 2,440 | 88% | 113 | 0 | 0 |  |
| PCN | Pitcairn | 1 | 0 | 0 |  | 0 | 0 | 0 |  |
| [PLW](coverage/PLW.png) | Palau | 84 | 0 | 24 | 75% | 6 | 0 | 0 |  |
| [POL](coverage/POL.png) | Poland | 47,719 | 0 | 39,227 | 80% | 677 | 0 | 0 |  |
| [PRI](coverage/PRI.png) | Puerto Rico | 2,475 | 0 | 2,347 | 58% | 25 | 0 | 0 |  |
| [PRK](coverage/PRK.png) | North Korea | 35,052 | 0 | 979 | 97% | 31 | 0 | 0 |  |
| [PSX](coverage/PSX.png) | Palestinian Territory | 1,238 | 0 | 1,116 | 83% | 9 | 0 | 0 |  |
| [PYF](coverage/PYF.png) | French Polynesia | 406 | 0 | 40 | 68% | 1 | 0 | 0 |  |
| REU | Reunion | 783 | 0 | 0 |  | 0 | 0 | 0 |  |
| [ROU](coverage/ROU.png) | Romania | 18,241 | 0 | 17,008 | 75% | 439 | 0 | 0 |  |
| SCG | Serbia and Montenegro | 0 | 0 | 0 |  | 0 | 0 | 0 |  |
| [SGP](coverage/SGP.png) | Singapore | 381 | 0 | 320 | 98% | 2 | 0 | 0 |  |
| SHN | Saint Helena | 20 | 0 | 0 |  | 0 | 0 | 0 |  |
| SJM | Svalbard and Jan Mayen | 11 | 0 | 0 |  | 0 | 0 | 0 |  |
| [SLE](coverage/SLE.png) | Sierra Leone | 14,385 | 0 | 4,272 | 93% | 105 | 0 | 0 |  |
| [SMR](coverage/SMR.png) | San Marino | 24 | 0 | 43 | 84% | 1 | 0 | 0 |  |
| SPM | Saint Pierre and Miquelon | 13 | 0 | 0 |  | 0 | 0 | 0 |  |
| [SRB](coverage/SRB.png) | Serbia | 9,509 | 0 | 4,388 | 73% | 132 | 0 | 0 |  |
| [STP](coverage/STP.png) | Sao Tome and Principe | 563 | 0 | 98 | 98% | 5 | 0 | 0 |  |
| [SVK](coverage/SVK.png) | Slovakia | 5,038 | 0 | 5,171 | 81% | 98 | 0 | 0 |  |
| [SVN](coverage/SVN.png) | Slovenia | 6,581 | 0 | 2,090 | 91% | 40 | 0 | 0 |  |
| SXM | Sint Maarten | 62 | 0 | 0 |  | 0 | 0 | 0 |  |
| TKL | Tokelau | 5 | 0 | 0 |  | 0 | 0 | 0 |  |
| [TON](coverage/TON.png) | Tonga | 149 | 0 | 117 | 85% | 11 | 0 | 0 |  |
| [TUV](coverage/TUV.png) | Tuvalu | 26 | 0 | 12 | 100% | 9 | 0 | 0 |  |
| UMI | United States Minor Outlying Islands | 7 | 0 | 0 |  | 0 | 0 | 0 |  |
| VAT | Vatican | 1 | 0 | 0 |  | 0 | 0 | 0 |  |
| [VCT](coverage/VCT.png) | Saint Vincent and the Grenadines | 165 | 0 | 83 | 84% | 6 | 0 | 0 |  |
| VGB | British Virgin Islands | 142 | 0 | 0 |  | 0 | 0 | 0 |  |
| [VIR](coverage/VIR.png) | U.S. Virgin Islands | 222 | 0 | 142 | 93% | 8 | 0 | 0 |  |
| [VUT](coverage/VUT.png) | Vanuatu | 1,907 | 0 | 148 | 69% | 38 | 0 | 0 |  |
| WLF | Wallis and Futuna | 99 | 0 | 0 |  | 0 | 0 | 0 |  |
| [WSM](coverage/WSM.png) | Samoa | 408 | 0 | 279 | 89% | 24 | 0 | 0 |  |

## India by state

The state is that of the nearest named place.

| State | Patches | Covered | Squares | Holes | Uncovered in holes |
|---|--:|--:|--:|--:|--:|
| Maharashtra | 51,690 | 45% | 498 | 200 | 22,344 |
| Rajasthan | 45,282 | 44% | 548 | 248 | 20,362 |
| West Bengal | 23,682 | 24% | 160 | 97 | 15,028 |
| Gujarat | 25,006 | 28% | 292 | 202 | 14,445 |
| Assam | 13,603 | 13% | 152 | 129 | 11,472 |
| Uttar Pradesh | 113,505 | 89% | 419 | 45 | 10,302 |
| Madhya Pradesh | 41,394 | 71% | 545 | 133 | 8,933 |
| Bihar | 43,764 | 80% | 177 | 37 | 6,803 |
| Odisha | 14,202 | 47% | 250 | 102 | 6,082 |
| Karnataka | 32,230 | 73% | 309 | 64 | 5,317 |
| Andhra Pradesh | 23,805 | 71% | 319 | 59 | 4,034 |
| Tamil Nadu | 38,749 | 83% | 219 | 20 | 2,353 |
| Jharkhand | 11,412 | 72% | 158 | 41 | 2,231 |
| Chhattisgarh | 14,607 | 79% | 235 | 63 | 1,924 |
| Telangana | 16,037 | 71% | 186 | 27 | 1,789 |
| Himachal Pradesh | 4,805 | 63% | 73 | 13 | 1,666 |
| Punjab | 16,635 | 76% | 100 | 12 | 1,229 |
| Kerala | 10,077 | 62% | 73 | 10 | 1,109 |
| Tripura | 1,469 | 15% | 22 | 18 | 1,065 |
| Haryana | 10,694 | 75% | 101 | 12 | 795 |
| Manipur | 1,220 | 19% | 39 | 21 | 731 |
| Meghalaya | 1,035 | 19% | 48 | 34 | 598 |
| Jammu and Kashmir | 4,889 | 85% | 67 | 8 | 487 |
| Nagaland | 869 | 27% | 33 | 17 | 323 |
| Arunachal Pradesh | 691 | 26% | 84 | 38 | 321 |
| Mizoram | 638 | 27% | 49 | 24 | 290 |
| Uttarakhand | 3,129 | 78% | 76 | 11 | 199 |
| Dadra and Nagar Haveli and Daman and Diu | 229 | 41% | 9 | 4 | 50 |
| Ladakh | 98 | 43% | 25 | 4 | 21 |
| Chandigarh | 94 | 86% | 5 | 1 | 13 |
| Andaman and Nicobar | 91 | 56% | 16 | 5 | 12 |
| Sikkim | 129 | 53% | 9 | 1 | 5 |
| no state given | 23 | 30% | 7 | 1 | 3 |
| Goa | 494 | 58% | 9 | 1 | 3 |
| Delhi | 783 | 100% | 7 | 0 | 0 |
| Puducherry | 250 | 86% | 8 | 0 | 0 |

## Names in the local script

1,615,972 of 2,781,813 places in the 62 countries that write in another script have a name in it in the GeoNames alternate names. "Wikidata" counts places without one that link to a Wikidata entry, which may have it.

| Code | Places | With local name | Share | Wikidata | By script |
|---|--:|--:|--:|--:|---|
| IND | 549,064 | 1,159 | 0.2% | 873 | Deva 1,011, Beng 841, Arab 722, Taml 659, Gujr 431, Telu 405, Knda 404, Orya 313, Mlym 214, Guru 165, Olck 103, Tibt 8, Mtei 4 |
| PAK | 149,349 | 571 | 0.4% | 378 | Arab 571 |
| NPL | 87,921 | 40 | 0.0% | 116 | Deva 40 |
| BGD | 49,059 | 54 | 0.1% | 79 | Beng 53 |
| MAR | 46,879 | 83 | 0.2% | 32 | Arab 82 |
| CHN | 899,882 | 857,616 | 95.3% | 163 | Hani 857,129, Arab 777, Tibt 605 |
| MMR | 54,629 | 20,524 | 37.6% | 666 | Mymr 20,524 |
| RUS | 192,161 | 166,697 | 86.7% | 65 | Cyrl 166,680 |
| BIH | 21,416 | 1,166 | 5.4% | 1,592 | Cyrl 1,165 |
| LKA | 17,838 | 212 | 1.2% | 1,170 | Taml 164, Sinh 138 |
| YEM | 81,206 | 67,662 | 83.3% | 15 | Arab 67,659 |
| LAO | 13,336 | 22 | 0.2% | 29 | Laoo 22 |
| TCD | 12,275 | 112 | 0.9% | 13 | Arab 112 |
| ETH | 11,114 | 38 | 0.3% | 64 | Ethi 37 |
| DZA | 8,312 | 323 | 3.9% | 22 | Arab 322 |
| KHM | 11,215 | 3,441 | 30.7% | 7 | Khmr 3,441 |
| SDN | 7,881 | 145 | 1.8% | 34 | Arab 145 |
| SRB | 9,509 | 2,038 | 21.4% | 1,163 | Cyrl 2,038 |
| IRN | 76,973 | 69,786 | 90.7% | 12 | Arab 69,785 |
| MRT | 7,635 | 729 | 9.5% | 5 | Arab 729 |
| KOR | 62,729 | 56,458 | 90.0% | 11 | Hang 56,390 |
| THA | 87,255 | 81,062 | 92.9% | 0 | Thai 81,052 |
| JPN | 50,767 | 46,791 | 92.2% | 16 | Hani 46,605, Kana 21,155 |
| MNE | 4,015 | 92 | 2.3% | 55 | Cyrl 92 |
| KAZ | 13,485 | 9,770 | 72.5% | 11 | Cyrl 9,770 |
| IRQ | 22,448 | 19,455 | 86.7% | 7 | Arab 19,455 |
| EGY | 12,079 | 9,318 | 77.1% | 18 | Arab 9,318 |
| PRK | 35,052 | 32,565 | 92.9% | 0 | Hang 32,511 |
| TUN | 2,222 | 207 | 9.3% | 10 | Arab 207 |
| SAU | 5,113 | 3,454 | 67.6% | 24 | Arab 3,448 |
| BLR | 25,565 | 24,036 | 94.0% | 0 | Cyrl 24,030 |
| GRC | 14,998 | 13,505 | 90.0% | 29 | Grek 13,502 |
| MNG | 1,535 | 154 | 10.0% | 1 | Cyrl 154 |
| LBN | 3,712 | 2,392 | 64.4% | 4 | Arab 2,392 |
| ERI | 1,367 | 57 | 4.2% | 2 | Arab 52, Ethi 18 |
| GEO | 5,373 | 4,168 | 77.6% | 17 | Geor 4,168 |
| AFG | 31,511 | 30,432 | 96.6% | 9 | Arab 30,431 |
| TWN | 16,101 | 15,118 | 93.9% | 1 | Hani 15,118 |
| SYR | 11,600 | 10,845 | 93.5% | 1 | Arab 10,845 |
| OMN | 5,950 | 5,363 | 90.1% | 23 | Arab 5,363 |
| ARE | 2,401 | 1,892 | 78.8% | 83 | Arab 1,892 |
| LBY | 906 | 464 | 51.2% | 1 | Arab 464 |
| PSX | 1,238 | 885 | 71.5% | 34 | Arab 885 |
| COM | 394 | 43 | 10.9% | 53 | Arab 43 |
| HKG | 1,341 | 997 | 74.3% | 5 | Hani 997 |
| BTN | 253 | 5 | 2.0% | 80 | Tibt 5 |
| UKR | 33,341 | 33,204 | 99.6% | 4 | Cyrl 33,204 |
| MDV | 119 | 7 | 5.9% | 2 | Thaa 7 |
| JOR | 1,753 | 1,661 | 94.8% | 3 | Arab 1,661 |
| ISR | 1,684 | 1,595 | 94.7% | 13 | Hebr 1,583, Arab 318 |
| ARM | 1,401 | 1,322 | 94.4% | 20 | Armn 1,322 |
| MKD | 2,633 | 2,588 | 98.3% | 0 | Cyrl 2,561 |
| CYP | 752 | 714 | 94.9% | 10 | Grek 714 |
| DJI | 70 | 35 | 50.0% | 0 | Arab 35 |
| BGR | 7,152 | 7,122 | 99.6% | 3 | Cyrl 7,116 |
| TJK | 2,763 | 2,736 | 99.0% | 1 | Cyrl 2,736 |
| SAH | 49 | 27 | 55.1% | 1 | Arab 27 |
| KWT | 127 | 118 | 92.9% | 0 | Arab 118 |
| BHR | 123 | 119 | 96.7% | 2 | Arab 119 |
| KGZ | 2,512 | 2,509 | 99.9% | 0 | Cyrl 2,509 |
| QAT | 261 | 260 | 99.6% | 0 | Arab 260 |
| MAC | 9 | 9 | 100.0% | 0 | Hani 9 |
