export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  rota: {
    Tables: {
      leave: {
        Row: {
          id: string;
          owner_id: string;
          person_id: string;
          first_day: string;
          last_day: string;
          reason: string;
          status: 'asked' | 'granted' | 'refused';
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          person_id: string;
          first_day: string;
          last_day: string;
          reason?: string;
          status?: 'asked' | 'granted' | 'refused';
          created_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          person_id?: string;
          first_day?: string;
          last_day?: string;
          reason?: string;
          status?: 'asked' | 'granted' | 'refused';
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'leave_owner_id_person_id_fkey';
            columns: ['owner_id', 'person_id'];
            isOneToOne: false;
            referencedRelation: 'people';
            referencedColumns: ['id', 'owner_id'];
          },
        ];
      };
      people: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          role: string;
          hours: number;
          token: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          name: string;
          role: string;
          hours?: number;
          token?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          name?: string;
          role?: string;
          hours?: number;
          token?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      shifts: {
        Row: {
          id: string;
          owner_id: string;
          person_id: string | null;
          role: string;
          day: string;
          starts: number;
          ends: number;
          is_published: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          person_id?: string | null;
          role: string;
          day: string;
          starts: number;
          ends: number;
          is_published?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          person_id?: string | null;
          role?: string;
          day?: string;
          starts?: number;
          ends?: number;
          is_published?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shifts_owner_id_person_id_fkey';
            columns: ['owner_id', 'person_id'];
            isOneToOne: false;
            referencedRelation: 'people';
            referencedColumns: ['id', 'owner_id'];
          },
        ];
      };
    };
    Views: Record<never, never>;
    Functions: {
      ask_leave: {
        Args: { token: string; first_day: string; last_day: string; reason: string };
        Returns: undefined;
      };
      copy_week: {
        Args: { monday: string };
        Returns: number;
      };
      fill_demo: {
        Args: { language: string };
        Returns: undefined;
      };
      my_page: {
        Args: { token: string; today: string };
        Returns: Json;
      };
      publish_week: {
        Args: { monday: string };
        Returns: number;
      };
      take_shift: {
        Args: { token: string; shift: string };
        Returns: undefined;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
