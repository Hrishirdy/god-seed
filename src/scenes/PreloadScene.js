import Phaser from 'phaser';
import { GAME_CONFIG } from '../config.js';
import { ART_THEME } from '../ui/theme.js';

/**
 * Loads crisp SVG character, tree, monster, and UI icon assets before StartScene.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('PreloadScene');
  }

  preload() {
    const { WIDTH, HEIGHT } = GAME_CONFIG;

    this.add
      .text(WIDTH / 2, HEIGHT / 2 - 20, 'Loading God Seed...', {
        fontFamily: ART_THEME.FONT_FAMILY,
        fontSize: '20px',
        fontStyle: 'bold',
        color: ART_THEME.WOOD_UI.TEXT_CREAM,
      })
      .setOrigin(0.5);

    // Hero parts (rasterized cleanly at 2x target size)
    this.load.svg('hero_head_down', '/assets/hero/hero_head_down.svg', { width: 96, height: 96 });
    this.load.svg('hero_head_up', '/assets/hero/hero_head_up.svg', { width: 96, height: 96 });
    this.load.svg('hero_head_side', '/assets/hero/hero_head_side.svg', { width: 96, height: 96 });
    this.load.svg('hero_torso_down', '/assets/hero/hero_torso_down.svg', { width: 96, height: 96 });
    this.load.svg('hero_torso_up', '/assets/hero/hero_torso_up.svg', { width: 96, height: 96 });
    this.load.svg('hero_torso_side', '/assets/hero/hero_torso_side.svg', { width: 96, height: 96 });
    this.load.svg('hero_scarf_tail', '/assets/hero/hero_scarf_tail.svg', { width: 64, height: 48 });
    this.load.svg('hero_boot', '/assets/hero/hero_boot.svg', { width: 40, height: 40 });
    this.load.svg('hero_arm', '/assets/hero/hero_arm.svg', { width: 40, height: 44 });

    // Vessels & Weapons
    this.load.svg('vessel_spoon', '/assets/hero/vessel_spoon.svg', { width: 56, height: 56 });
    this.load.svg('vessel_bucket', '/assets/hero/vessel_bucket.svg', { width: 56, height: 56 });
    this.load.svg('vessel_tank', '/assets/hero/vessel_tank.svg', { width: 64, height: 64 });
    this.load.svg('weapon_katana', '/assets/hero/weapon_katana.svg', { width: 80, height: 32 });
    this.load.svg('weapon_gun', '/assets/hero/weapon_gun.svg', { width: 60, height: 40 });

    // Tree stages (5 distinct hand-painted stages)
    this.load.svg('tree_stage_1', '/assets/tree/tree_stage1_seed.svg', { width: 128, height: 128 });
    this.load.svg('tree_stage_2', '/assets/tree/tree_stage2_sprout.svg', { width: 160, height: 160 });
    this.load.svg('tree_stage_3', '/assets/tree/tree_stage3_young.svg', { width: 220, height: 220 });
    this.load.svg('tree_stage_4', '/assets/tree/tree_stage4_big.svg', { width: 280, height: 280 });
    this.load.svg('tree_stage_5', '/assets/tree/tree_stage5_god.svg', { width: 340, height: 340 });

    // Background scenery props
    this.load.svg('prop_rock_1', '/assets/world/prop_rock_1.svg', { width: 72, height: 56 });
    this.load.svg('prop_rock_2', '/assets/world/prop_rock_2.svg', { width: 64, height: 52 });
    this.load.svg('prop_bush_dry', '/assets/world/prop_bush_dry.svg', { width: 76, height: 64 });
    this.load.svg('prop_bush_green', '/assets/world/prop_bush_green.svg', { width: 76, height: 64 });
    this.load.svg('prop_dead_tree', '/assets/world/prop_dead_tree.svg', { width: 110, height: 120 });
    this.load.svg('prop_edge_tree_green', '/assets/world/prop_edge_tree_green.svg', { width: 110, height: 120 });
    this.load.svg('prop_lilypad', '/assets/world/prop_lilypad.svg', { width: 48, height: 36 });

    // Monsters & Lake Guardian boss
    this.load.svg('monster_mudling', '/assets/monsters/monster_mudling.svg', { width: 80, height: 80 });
    this.load.svg('monster_fang', '/assets/monsters/monster_fang.svg', { width: 96, height: 96 });
    this.load.svg('boss_lake_guardian', '/assets/monsters/boss_lake_guardian.svg', { width: 144, height: 144 });

    // UI icons
    this.load.svg('icon_coin', '/assets/ui/icon_coin.svg', { width: 40, height: 40 });
    this.load.svg('icon_aura', '/assets/ui/icon_aura.svg', { width: 40, height: 40 });
    this.load.svg('icon_heart', '/assets/ui/icon_heart.svg', { width: 40, height: 40 });
    this.load.svg('icon_fist', '/assets/ui/icon_fist.svg', { width: 48, height: 48 });
    this.load.svg('icon_lock', '/assets/ui/icon_lock.svg', { width: 32, height: 32 });
  }

  create() {
    this.scene.start('StartScene');
  }
}
