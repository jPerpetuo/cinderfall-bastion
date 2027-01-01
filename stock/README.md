# Stock of the closed rooms

Furniture, pipes, lamps and wall surfaces of version 0.2. `build.cjs` reads this folder and packs it into the game.

- `index.json` lists every piece: vertex and index counts, the numbers that turn the packed integers back into metres and texture coordinates, its size and its surface.
- `geo/<piece>.bin` holds the packed mesh.
- `tex/<surface>.c.webp` is the colour, with occlusion baked in. `tex/<surface>.n.webp` keeps the slope in red and green and the roughness in blue.

## Origin

The 75 assets below come from [Poly Haven](https://polyhaven.com) under [CC0](https://docs.polyhaven.com/en/faq): free to use, change and share, no credit required. They were reduced, darkened and aged for this game. The sheet of `marks` (bullet holes, claws, soot) was painted by code for this game. Every wall, ceiling and floor is a photograph.

The scripts that reduced and aged the pieces are not in the repository yet. To change a piece today, replace its files and its line in the index.

| Poly Haven asset | Pieces in `geo/` |
| --- | --- |
| [BarberShopChair_01](https://polyhaven.com/a/BarberShopChair_01) | barberchair |
| [Barrel_01](https://polyhaven.com/a/Barrel_01) | barrel |
| [barrel_03](https://polyhaven.com/a/barrel_03) | keg |
| [barrel_stove](https://polyhaven.com/a/barrel_stove) | fireburn |
| [bench_vice_01](https://polyhaven.com/a/bench_vice_01) | vice |
| [broken_brick_wall](https://polyhaven.com/a/broken_brick_wall) | surface only |
| [can_rusted](https://polyhaven.com/a/can_rusted) | can |
| [concrete_road_barrier](https://polyhaven.com/a/concrete_road_barrier) | barrier |
| [concrete_wall_008](https://polyhaven.com/a/concrete_wall_008) | surface only |
| [cracked_concrete_wall](https://polyhaven.com/a/cracked_concrete_wall) | surface only |
| [damaged_concrete_floor](https://polyhaven.com/a/damaged_concrete_floor) | surface only |
| [dirty_tiles](https://polyhaven.com/a/dirty_tiles) | surface only |
| [electric_stove](https://polyhaven.com/a/electric_stove) | cooker |
| [exterior_aircon_unit](https://polyhaven.com/a/exterior_aircon_unit) | aircon |
| [green_metal_rust](https://polyhaven.com/a/green_metal_rust) | surface only |
| [hand_truck](https://polyhaven.com/a/hand_truck) | truck |
| [hanging_industrial_lamp](https://polyhaven.com/a/hanging_industrial_lamp) | hanglamp |
| [industrial_caged_sconce](https://polyhaven.com/a/industrial_caged_sconce) | sconce |
| [industrial_storage_cart](https://polyhaven.com/a/industrial_storage_cart) | storcart |
| [industrial_wall_lamp](https://polyhaven.com/a/industrial_wall_lamp) | walllamp |
| [korean_fire_extinguisher_01](https://polyhaven.com/a/korean_fire_extinguisher_01) | extinguisher |
| [large_iron_gate](https://polyhaven.com/a/large_iron_gate) | irongate |
| [long_white_tiles](https://polyhaven.com/a/long_white_tiles) | surface only |
| [machete](https://polyhaven.com/a/machete) | machete |
| [medical_box](https://polyhaven.com/a/medical_box) | medbox, medlid, medopen |
| [metal_grate_rusty](https://polyhaven.com/a/metal_grate_rusty) | surface only |
| [metal_jerrycan_green](https://polyhaven.com/a/metal_jerrycan_green) | jerrycan |
| [metal_office_desk](https://polyhaven.com/a/metal_office_desk) | desk |
| [metal_plate_02](https://polyhaven.com/a/metal_plate_02) | surface only |
| [metal_stool_01](https://polyhaven.com/a/metal_stool_01) | stool |
| [metal_tool_chest](https://polyhaven.com/a/metal_tool_chest) | toolchest |
| [metal_trash_can](https://polyhaven.com/a/metal_trash_can) | trashcan, trashlid |
| [modular_airduct_circular_01](https://polyhaven.com/a/modular_airduct_circular_01) | ductfan, roundbend, roundduct |
| [modular_airduct_rectangular_01](https://polyhaven.com/a/modular_airduct_rectangular_01) | duct, ductbend, ductdrop, ventgrid, ventshut |
| [modular_electric_cables](https://polyhaven.com/a/modular_electric_cables) | socket, switch |
| [modular_industrial_pipes_01](https://polyhaven.com/a/modular_industrial_pipes_01) | pipearm, pipebend, pipeell, pipelong, pipeshort, pipetee, valve |
| [mounted_fluorescent_lights](https://polyhaven.com/a/mounted_fluorescent_lights) | tube, tubecage |
| [old_bed_frame](https://polyhaven.com/a/old_bed_frame) | bedframe |
| [old_drill_press](https://polyhaven.com/a/old_drill_press) | drillpress |
| [old_gas_mask](https://polyhaven.com/a/old_gas_mask) | mask |
| [old_military_compressor](https://polyhaven.com/a/old_military_compressor) | compressor |
| [old_military_crate](https://polyhaven.com/a/old_military_crate) | crate, cratelid, crateopen |
| [old_tyre](https://polyhaven.com/a/old_tyre) | tyre |
| [overhead_crane](https://polyhaven.com/a/overhead_crane) | crane, winch |
| [peeling_painted_wall](https://polyhaven.com/a/peeling_painted_wall) | surface only |
| [pipe_wrench](https://polyhaven.com/a/pipe_wrench) | wrench |
| [portable_generator](https://polyhaven.com/a/portable_generator) | generator |
| [portable_welding_cart](https://polyhaven.com/a/portable_welding_cart) | welder |
| [power_box_01](https://polyhaven.com/a/power_box_01) | powerbox |
| [propane_tank](https://polyhaven.com/a/propane_tank) | propane |
| [rebar_reinforced_concrete](https://polyhaven.com/a/rebar_reinforced_concrete) | surface only |
| [red_brick](https://polyhaven.com/a/red_brick) | surface only |
| [rusted_shutter](https://polyhaven.com/a/rusted_shutter) | surface only |
| [rusted_wheel_rim_01](https://polyhaven.com/a/rusted_wheel_rim_01) | rim |
| [rusty_metal_04](https://polyhaven.com/a/rusty_metal_04) | surface only |
| [rusty_metal_grid](https://polyhaven.com/a/rusty_metal_grid) | surface only |
| [security_camera_01](https://polyhaven.com/a/security_camera_01) | camera |
| [sledgehammer_01](https://polyhaven.com/a/sledgehammer_01) | sledge |
| [steel_frame_shelves_01](https://polyhaven.com/a/steel_frame_shelves_01) | shelf |
| [television_02](https://polyhaven.com/a/television_02) | tv |
| [tool_cart](https://polyhaven.com/a/tool_cart) | toolcart |
| [trashbag](https://polyhaven.com/a/trashbag) | trashbag |
| [utility_box_01](https://polyhaven.com/a/utility_box_01) | cabinet |
| [utility_box_02](https://polyhaven.com/a/utility_box_02) | cabinet2 |
| [vintage_radio_transceiver](https://polyhaven.com/a/vintage_radio_transceiver) | radio |
| [vintage_suitcase](https://polyhaven.com/a/vintage_suitcase) | suitcase |
| [wall_clock](https://polyhaven.com/a/wall_clock) | clock |
| [wet_mossy_concrete_wall](https://polyhaven.com/a/wet_mossy_concrete_wall) | surface only |
| [wheelchair_01](https://polyhaven.com/a/wheelchair_01) | wheelchair |
| [wooden_ladder](https://polyhaven.com/a/wooden_ladder) | ladder |
| [wooden_military_crate](https://polyhaven.com/a/wooden_military_crate) | woodcrate, woodlid |
| [worn_corrugated_iron](https://polyhaven.com/a/worn_corrugated_iron) | surface only |
| [worn_metal_rack](https://polyhaven.com/a/worn_metal_rack) | rack |
| [worn_mossy_plasterwall](https://polyhaven.com/a/worn_mossy_plasterwall) | surface only |
| [worn_tile_floor](https://polyhaven.com/a/worn_tile_floor) | surface only |
