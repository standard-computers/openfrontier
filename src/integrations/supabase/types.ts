export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      profiles: {
        Row: {
          created_at: string
          id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          username: string
        }
        Update: {
          created_at?: string
          id?: string
          username?: string
        }
        Relationships: []
      }
      resource_marketplace: {
        Row: {
          base_value: number
          can_float_on_water: boolean
          can_inflict_damage: boolean
          category: string | null
          consumable: boolean
          container_spawn_random: boolean
          container_spawn_resource_ids: string[] | null
          container_spawns_resources: boolean
          created_at: string
          created_by: string | null
          damage: number
          description: string | null
          destroyed_by: string[] | null
          destructible: boolean
          display: boolean
          emits_light: boolean
          gather_time: number
          gives_xp: boolean
          has_limited_lifetime: boolean
          health_gain: number
          holds_people: boolean
          holds_player: boolean
          icon: string
          id: string
          is_container: boolean
          is_floating: boolean
          life_decrease_per_use: number
          lifetime_hours: number | null
          max_life: number
          name: string
          passable: boolean
          people_capacity: number
          placeable: boolean
          produce_tile: boolean
          produce_tile_type: string | null
          produces_amount: number
          produces_interval_hours: number
          produces_resource: string | null
          projectile: boolean
          projectile_distance: number
          rarity: string
          recipe: Json | null
          rotatable: boolean
          spawn_chance: number
          spawn_tiles: string[]
          tile_height: number
          tile_width: number
          use_life: boolean
          xp_amount: number
        }
        ComputedFields: never
        Insert: {
          base_value?: number
          can_float_on_water?: boolean
          can_inflict_damage?: boolean
          category?: string | null
          consumable?: boolean
          container_spawn_random?: boolean
          container_spawn_resource_ids?: string[] | null
          container_spawns_resources?: boolean
          created_at?: string
          created_by?: string | null
          damage?: number
          description?: string | null
          destroyed_by?: string[] | null
          destructible?: boolean
          display?: boolean
          emits_light?: boolean
          gather_time?: number
          gives_xp?: boolean
          has_limited_lifetime?: boolean
          health_gain?: number
          holds_people?: boolean
          holds_player?: boolean
          icon?: string
          id?: string
          is_container?: boolean
          is_floating?: boolean
          life_decrease_per_use?: number
          lifetime_hours?: number | null
          max_life?: number
          name: string
          passable?: boolean
          people_capacity?: number
          placeable?: boolean
          produce_tile?: boolean
          produce_tile_type?: string | null
          produces_amount?: number
          produces_interval_hours?: number
          produces_resource?: string | null
          projectile?: boolean
          projectile_distance?: number
          rarity?: string
          recipe?: Json | null
          rotatable?: boolean
          spawn_chance?: number
          spawn_tiles?: string[]
          tile_height?: number
          tile_width?: number
          use_life?: boolean
          xp_amount?: number
        }
        Update: {
          base_value?: number
          can_float_on_water?: boolean
          can_inflict_damage?: boolean
          category?: string | null
          consumable?: boolean
          container_spawn_random?: boolean
          container_spawn_resource_ids?: string[] | null
          container_spawns_resources?: boolean
          created_at?: string
          created_by?: string | null
          damage?: number
          description?: string | null
          destroyed_by?: string[] | null
          destructible?: boolean
          display?: boolean
          emits_light?: boolean
          gather_time?: number
          gives_xp?: boolean
          has_limited_lifetime?: boolean
          health_gain?: number
          holds_people?: boolean
          holds_player?: boolean
          icon?: string
          id?: string
          is_container?: boolean
          is_floating?: boolean
          life_decrease_per_use?: number
          lifetime_hours?: number | null
          max_life?: number
          name?: string
          passable?: boolean
          people_capacity?: number
          placeable?: boolean
          produce_tile?: boolean
          produce_tile_type?: string | null
          produces_amount?: number
          produces_interval_hours?: number
          produces_resource?: string | null
          projectile?: boolean
          projectile_distance?: number
          rarity?: string
          recipe?: Json | null
          rotatable?: boolean
          spawn_chance?: number
          spawn_tiles?: string[]
          tile_height?: number
          tile_width?: number
          use_life?: boolean
          xp_amount?: number
        }
        Relationships: []
      }
      tile_requests: {
        Row: {
          amount: number | null
          created_at: string
          deadline_game_hour: number | null
          id: string
          kind: string
          npc_owner_id: string | null
          owner_id: string
          requester_id: string
          status: string
          tile_x: number
          tile_y: number
          world_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          deadline_game_hour?: number | null
          id?: string
          kind: string
          npc_owner_id?: string | null
          owner_id: string
          requester_id: string
          status?: string
          tile_x: number
          tile_y: number
          world_id: string
        }
        Update: {
          amount?: number | null
          created_at?: string
          deadline_game_hour?: number | null
          id?: string
          kind?: string
          npc_owner_id?: string | null
          owner_id?: string
          requester_id?: string
          status?: string
          tile_x?: number
          tile_y?: number
          world_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tile_requests_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      world_citizens: {
        Row: {
          revision: number
          strangers: Json | null
          world_id: string
        }
        ComputedFields: never
        Insert: {
          revision?: number
          strangers?: Json | null
          world_id: string
        }
        Update: {
          revision?: number
          strangers?: Json | null
          world_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_citizens_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: true
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      world_members: {
        Row: {
          id: string
          joined_at: string
          land_trade_coins: number
          player_data: NonNullable<Json>
          role: string
          user_id: string
          world_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          joined_at?: string
          land_trade_coins?: number
          player_data?: NonNullable<Json>
          role?: string
          user_id: string
          world_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          land_trade_coins?: number
          player_data?: NonNullable<Json>
          role?: string
          user_id?: string
          world_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_members_world_id_fkey"
            columns: ["world_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id"]
          },
        ]
      }
      worlds: {
        Row: {
          created_at: string
          enable_markets: boolean
          enable_npcs: boolean
          enable_strangers: boolean
          id: string
          join_code: string
          map_data: NonNullable<Json>
          markets: NonNullable<Json>
          name: string
          npc_aggression: string
          npc_count: number
          npc_land_trade_coins: NonNullable<Json>
          npc_tax_rates: NonNullable<Json>
          resource_ids: string[]
          resources: NonNullable<Json>
          stranger_density: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enable_markets?: boolean
          enable_npcs?: boolean
          enable_strangers?: boolean
          id?: string
          join_code?: string
          map_data: NonNullable<Json>
          markets?: NonNullable<Json>
          name: string
          npc_aggression?: string
          npc_count?: number
          npc_land_trade_coins?: NonNullable<Json>
          npc_tax_rates?: NonNullable<Json>
          resource_ids?: string[]
          resources: NonNullable<Json>
          stranger_density?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          enable_markets?: boolean
          enable_npcs?: boolean
          enable_strangers?: boolean
          id?: string
          join_code?: string
          map_data?: NonNullable<Json>
          markets?: NonNullable<Json>
          name?: string
          npc_aggression?: string
          npc_count?: number
          npc_land_trade_coins?: NonNullable<Json>
          npc_tax_rates?: NonNullable<Json>
          resource_ids?: string[]
          resources?: NonNullable<Json>
          stranger_density?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      assess_citizen_tax: {
        Args: { _citizen: Json; _day: number; _prior: Json; _rate: number }
        Returns: Json
      }
      can_edit_all_resources: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      create_player_tile_request: {
        Args: {
          _amount?: number
          _kind: string
          _world: string
          _x: number
          _y: number
        }
        Returns: string
      }
      create_tile_request: {
        Args: {
          _amount?: number
          _kind: string
          _world: string
          _x: number
          _y: number
        }
        Returns: string
      }
      create_world_with_owner:
        | {
            Args: {
              _map_data: Json
              _name: string
              _player_data: Json
              _resource_ids: string[]
              _user_id: string
            }
            Returns: string
          }
        | {
            Args: {
              _map_data: Json
              _name: string
              _player_data: Json
              _resources: Json
              _user_id: string
            }
            Returns: string
          }
      get_user_world_ids: { Args: { _user_id: string }; Returns: string[] }
      get_world_by_join_code: {
        Args: { code: string }
        Returns: {
          id: string
          name: string
        }[]
      }
      get_world_citizens: { Args: { _world_id: string }; Returns: Json }
      get_world_members: {
        Args: { _world_id: string }
        Returns: {
          id: string
          joined_at: string
          role: string
          user_id: string
          username: string
        }[]
      }
      get_world_resources: {
        Args: { _world_id: string }
        Returns: {
          base_value: number
          can_float_on_water: boolean
          can_inflict_damage: boolean
          category: string | null
          consumable: boolean
          container_spawn_random: boolean
          container_spawn_resource_ids: string[] | null
          container_spawns_resources: boolean
          created_at: string
          created_by: string | null
          damage: number
          description: string | null
          destroyed_by: string[] | null
          destructible: boolean
          display: boolean
          emits_light: boolean
          gather_time: number
          gives_xp: boolean
          has_limited_lifetime: boolean
          health_gain: number
          holds_people: boolean
          holds_player: boolean
          icon: string
          id: string
          is_container: boolean
          is_floating: boolean
          life_decrease_per_use: number
          lifetime_hours: number | null
          max_life: number
          name: string
          passable: boolean
          people_capacity: number
          placeable: boolean
          produce_tile: boolean
          produce_tile_type: string | null
          produces_amount: number
          produces_interval_hours: number
          produces_resource: string | null
          projectile: boolean
          projectile_distance: number
          rarity: string
          recipe: Json | null
          rotatable: boolean
          spawn_chance: number
          spawn_tiles: string[]
          tile_height: number
          tile_width: number
          use_life: boolean
          xp_amount: number
        }[]
        SetofOptions: {
          from: "*"
          to: "resource_marketplace"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_world_sovereignties: {
        Args: { _world_id: string }
        Returns: {
          sovereignty_flag: string
          sovereignty_founded_at: number
          sovereignty_motto: string
          sovereignty_name: string
          user_color: string
          user_id: string
          username: string
        }[]
      }
      get_world_sovereignties_with_home: {
        Args: { _world_id: string }
        Returns: {
          allow_outsider_gathering: boolean
          home: Json
          open_borders: boolean
          sovereignty_flag: string
          sovereignty_founded_at: number
          sovereignty_motto: string
          sovereignty_name: string
          user_color: string
          user_id: string
          username: string
        }[]
      }
      get_world_tax_policies: { Args: { _world_id: string }; Returns: Json }
      is_world_member: {
        Args: { _user_id: string; _world_id: string }
        Returns: boolean
      }
      is_world_owner: {
        Args: { _user_id: string; _world_id: string }
        Returns: boolean
      }
      join_world_by_code: {
        Args: { _join_code: string; _user_color?: string; _user_id: string }
        Returns: string
      }
      npc_land_response: {
        Args: {
          _aggression: string
          _amount: number
          _kind: string
          _value: number
        }
        Returns: string
      }
      resolve_tile_contests: { Args: { _world?: string }; Returns: number }
      respond_player_tile_request: {
        Args: { _action: string; _amount?: number; _id: string }
        Returns: undefined
      }
      respond_tile_request: {
        Args: { _action: string; _amount?: number; _id: string }
        Returns: undefined
      }
      save_world_citizens: {
        Args: { _revision: number; _strangers: Json; _world_id: string }
        Returns: Json
      }
      settle_npc_tile_request: { Args: { _id: string }; Returns: undefined }
      tile_land_value: {
        Args: { _world: string; _x: number; _y: number }
        Returns: number
      }
    }
    Enums: {
      app_role: "resource_editor"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["resource_editor"],
    },
  },
} as const
