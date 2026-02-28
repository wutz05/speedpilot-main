-- ============================================
-- SpeedPilot Database Schema
-- Run this in Supabase SQL Editor
-- ============================================

-- 1. Profiles table (extends Supabase auth.users)
CREATE TABLE profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  avatar_url TEXT,
  car_make TEXT,
  car_model TEXT,
  car_year INT,
  city TEXT,
  country TEXT,
  onboarding_completed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Trips table
CREATE TABLE trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  trip_type TEXT NOT NULL CHECK (trip_type IN ('normal', 'drag')),
  start_time BIGINT NOT NULL,
  end_time BIGINT NOT NULL,
  duration INT NOT NULL,
  expected_duration INT DEFAULT 0,
  distance REAL DEFAULT 0,
  max_speed REAL DEFAULT 0,
  avg_speed REAL DEFAULT 0,
  score INT DEFAULT 100,
  start_location TEXT DEFAULT '',
  end_location TEXT DEFAULT '',
  acceleration_0_100 REAL,
  acceleration_100_200 REAL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Trip coordinates (separate for performance)
CREATE TABLE trip_coordinates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID REFERENCES trips(id) ON DELETE CASCADE NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  speed REAL DEFAULT 0,
  altitude REAL,
  timestamp BIGINT NOT NULL,
  sort_order INT NOT NULL
);

-- Index for fast coordinate lookups
CREATE INDEX idx_trip_coordinates_trip_id ON trip_coordinates(trip_id, sort_order);

-- Index for leaderboard queries
CREATE INDEX idx_trips_user_max_speed ON trips(user_id, max_speed DESC);
CREATE INDEX idx_trips_user_accel ON trips(user_id, acceleration_0_100, acceleration_100_200);

-- ============================================
-- Row Level Security (RLS)
-- ============================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_coordinates ENABLE ROW LEVEL SECURITY;

-- Profiles: users can read all profiles (for leaderboard), but only update their own
CREATE POLICY "Profiles are viewable by everyone"
  ON profiles FOR SELECT
  USING (true);

CREATE POLICY "Users can insert their own profile"
  ON profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update their own profile"
  ON profiles FOR UPDATE
  USING (auth.uid() = id);

-- Trips: users can read all trips (for leaderboard), but only insert/update/delete their own
CREATE POLICY "Trips are viewable by everyone"
  ON trips FOR SELECT
  USING (true);

CREATE POLICY "Users can insert their own trips"
  ON trips FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own trips"
  ON trips FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own trips"
  ON trips FOR DELETE
  USING (auth.uid() = user_id);

-- Coordinates: same as trips
CREATE POLICY "Coordinates are viewable by everyone"
  ON trip_coordinates FOR SELECT
  USING (true);

CREATE POLICY "Users can insert coordinates for their own trips"
  ON trip_coordinates FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM trips WHERE trips.id = trip_coordinates.trip_id AND trips.user_id = auth.uid()
    )
  );

-- ============================================
-- Auto-create profile on signup
-- ============================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, username, created_at)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', 'Driver_' || LEFT(NEW.id::text, 6)),
    NOW()
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================
-- Leaderboard views
-- ============================================

-- Max Speed leaderboard
CREATE OR REPLACE FUNCTION get_leaderboard_max_speed(scope_country TEXT DEFAULT NULL)
RETURNS TABLE (
  rank BIGINT,
  user_id UUID,
  username TEXT,
  avatar_url TEXT,
  car_make TEXT,
  car_model TEXT,
  total_trips BIGINT,
  value REAL
) AS $$
  SELECT
    ROW_NUMBER() OVER (ORDER BY MAX(t.max_speed) DESC) as rank,
    p.id as user_id,
    p.username,
    p.avatar_url,
    p.car_make,
    p.car_model,
    COUNT(t.id) as total_trips,
    MAX(t.max_speed) as value
  FROM profiles p
  JOIN trips t ON t.user_id = p.id
  WHERE (scope_country IS NULL OR p.country = scope_country)
  GROUP BY p.id, p.username, p.avatar_url, p.car_make, p.car_model
  ORDER BY value DESC
  LIMIT 50;
$$ LANGUAGE sql STABLE;

-- 0-100 leaderboard (lower is better)
CREATE OR REPLACE FUNCTION get_leaderboard_0_100(scope_country TEXT DEFAULT NULL)
RETURNS TABLE (
  rank BIGINT,
  user_id UUID,
  username TEXT,
  avatar_url TEXT,
  car_make TEXT,
  car_model TEXT,
  total_trips BIGINT,
  value REAL
) AS $$
  SELECT
    ROW_NUMBER() OVER (ORDER BY MIN(t.acceleration_0_100) ASC) as rank,
    p.id as user_id,
    p.username,
    p.avatar_url,
    p.car_make,
    p.car_model,
    COUNT(t.id) as total_trips,
    MIN(t.acceleration_0_100) as value
  FROM profiles p
  JOIN trips t ON t.user_id = p.id
  WHERE t.acceleration_0_100 IS NOT NULL
    AND (scope_country IS NULL OR p.country = scope_country)
  GROUP BY p.id, p.username, p.avatar_url, p.car_make, p.car_model
  ORDER BY value ASC
  LIMIT 50;
$$ LANGUAGE sql STABLE;

-- 100-200 leaderboard (lower is better)
CREATE OR REPLACE FUNCTION get_leaderboard_100_200(scope_country TEXT DEFAULT NULL)
RETURNS TABLE (
  rank BIGINT,
  user_id UUID,
  username TEXT,
  avatar_url TEXT,
  car_make TEXT,
  car_model TEXT,
  total_trips BIGINT,
  value REAL
) AS $$
  SELECT
    ROW_NUMBER() OVER (ORDER BY MIN(t.acceleration_100_200) ASC) as rank,
    p.id as user_id,
    p.username,
    p.avatar_url,
    p.car_make,
    p.car_model,
    COUNT(t.id) as total_trips,
    MIN(t.acceleration_100_200) as value
  FROM profiles p
  JOIN trips t ON t.user_id = p.id
  WHERE t.acceleration_100_200 IS NOT NULL
    AND (scope_country IS NULL OR p.country = scope_country)
  GROUP BY p.id, p.username, p.avatar_url, p.car_make, p.car_model
  ORDER BY value ASC
  LIMIT 50;
$$ LANGUAGE sql STABLE;
