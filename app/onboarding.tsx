import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
  TextInput,
  FlatList,
  Animated,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useRouter } from 'expo-router';
import {
  Gauge,
  Route,
  Timer,
  Zap,
  TrendingUp,
  Search,
  ChevronRight,
  Check,
  Car,
} from 'lucide-react-native';
import Colors from '@/constants/colors';
import { cars } from '@/mocks/cars';
import { useOnboarding } from '@/contexts/OnboardingContext';
import { useAuth } from '@/contexts/AuthContext';
import type { Car as CarType } from '@/mocks/cars';

const { height } = Dimensions.get('window');
const TOTAL_PAGES = 5;

// Module-level cache — shared between list items + preview, persists for session
const wikiImageCache = new Map<string, string>();

// Curated list shown before the user starts typing
const POPULAR_PAIRS: [string, string][] = [
  ['BMW',           'M3 Competition (G80)'],
  ['BMW',           'M5 Competition (F90)'],
  ['BMW',           'M4 Competition (G82)'],
  ['Mercedes-Benz', 'C 63 AMG (W205)'],
  ['Mercedes-Benz', 'G 63 AMG (W463A)'],
  ['Mercedes-Benz', 'AMG GT (C190)'],
  ['Audi',          'RS 6 Avant (C8)'],
  ['Volkswagen',    'Golf GTI (Mk8)'],
  ['Volkswagen',    'Golf R (Mk8)'],
  ['Porsche',       '911 (992)'],
  ['Porsche',       '911 GT3 (992)'],
  ['Ferrari',       '296 GTB'],
  ['Lamborghini',   'Huracán Tecnica'],
  ['Tesla',         'Model 3 (Highland)'],
  ['Ford',          'Mustang GT (S550)'],
  ['Nissan',        'GT-R (R35)'],
];

const popularCars = POPULAR_PAIRS
  .map(([make, model]) => cars.find(c => c.make === make && c.model === model))
  .filter(Boolean) as import('@/mocks/cars').Car[];

/** Build ordered list of Wikipedia article titles to try for a given car. */
function getWikiTitles(make: string, model: string): string[] {
  const t: string[] = [];

  // Extract generation code from parentheses: "M3 (E90)" → base="M3", gen="E90"
  const genMatch = model.match(/^(.+?)\s+\(([^)]+)\)$/);
  const base = genMatch ? genMatch[1].trim() : model;
  const gen  = genMatch ? genMatch[2].trim() : null;

  if (make === 'BMW') {
    if (gen) {
      // BMW chassis-code articles ("BMW E90", "BMW F30", "BMW G80") are generation-specific
      t.push(`BMW ${gen}`);
      t.push(`BMW ${base} (${gen})`);
    }
    const erMatch = base.match(/^(\d+)er\b/i);
    if (erMatch) {
      if (gen) t.push(`BMW ${erMatch[1]} Series (${gen})`);
      t.push(`BMW ${erMatch[1]} Series`);
    } else {
      t.push(`BMW ${base}`);
    }

  } else if (make === 'Mercedes-Benz') {
    if (gen && /^[A-Z]\d+/.test(gen)) {
      // Mercedes chassis articles: "Mercedes-Benz W205", "Mercedes-Benz C257", "Mercedes-Benz H247"
      t.push(`Mercedes-Benz ${gen}`);
    }
    // AMG-specific article (before class fallback)
    if (base.includes('AMG')) {
      const amgM = base.match(/^([A-Z](?:L[A-Z])?)\s+(\d+)\b/);
      if (amgM) t.push(`Mercedes-AMG ${amgM[1]} ${amgM[2]}`);
      if (base.startsWith('AMG GT')) t.push('Mercedes-AMG GT');
      if (base.startsWith('G '))     t.push('Mercedes-AMG G 63');
    }
    const w0 = base.split(' ')[0];
    if (/^[ABCES]$/.test(w0))        t.push(`Mercedes-Benz ${w0}-Class`);
    else if (/^GL[ABCES]$/.test(w0)) t.push(`Mercedes-Benz ${w0}-Class`);
    else if (w0 === 'G')             t.push('Mercedes-Benz G-Class');
    else if (/^CL[AS]$/.test(w0))   t.push(`Mercedes-Benz ${w0}-Class`);
    else if (w0 === 'SL')            t.push('Mercedes-Benz SL-Class');
    else if (base.startsWith('AMG GT')) t.push('Mercedes-AMG GT', 'Mercedes-Benz AMG GT');
    else if (/^EQ/.test(w0))         t.push(`Mercedes-Benz ${w0}`);
    t.push(`Mercedes-Benz ${base}`);

  } else if (make === 'Audi') {
    if (gen && /^[A-Z]\d+$/.test(gen)) {
      // Audi chassis articles: "Audi B9", "Audi C8", "Audi 4M"
      t.push(`Audi ${gen}`);
    }
    if (base.startsWith('RS ')) {
      const n = base.split(' ')[1];
      if (gen) t.push(`Audi RS ${n} (${gen})`);
      t.push(`Audi RS ${n}`, `Audi RS${n}`);
    } else if (base.startsWith('e-tron')) {
      t.push('Audi e-tron GT', 'Audi e-tron');
    } else {
      if (gen) t.push(`Audi ${base} (${gen})`);
      t.push(`Audi ${base.split(' ')[0]}`);
    }
    t.push(`Audi ${base}`);

  } else if (make === 'Volkswagen') {
    if (gen) {
      const mkMatch = gen.match(/^Mk(\d+)$/i);
      const golfNumMatch = base.match(/^Golf (\d+)\b/i);
      if (mkMatch) {
        // "Golf GTI (Mk8)" → "Volkswagen Golf Mk8" then "Volkswagen Golf GTI"
        t.push(`Volkswagen ${base.split(' ')[0]} Mk${mkMatch[1]}`);
        t.push(`Volkswagen Golf Mk${mkMatch[1]}`);
      } else if (golfNumMatch) {
        t.push(`Volkswagen Golf Mk${golfNumMatch[1]}`);
      }
    }
    const idM = base.match(/^(ID\.\d+)/);
    if (idM) {
      t.push(`Volkswagen ${idM[1]}`);
    } else {
      if (gen) t.push(`Volkswagen ${base} (${gen})`);
      t.push(`Volkswagen ${base.split(' ')[0]}`);
    }
    t.push(`Volkswagen ${base}`);

  } else if (make === 'Porsche') {
    if (gen && /^\d{3}$/.test(gen)) {
      // Porsche generation articles: "Porsche 992", "Porsche 991", "Porsche 997"
      t.push(`Porsche ${gen}`);
    }
    if (base.startsWith('911'))            t.push('Porsche 911');
    else if (base.startsWith('718 Cayman')) t.push('Porsche 718 Cayman');
    else if (base.startsWith('718 Boxster')) t.push('Porsche 718 Boxster');
    else {
      t.push(`Porsche ${base.split(' ')[0]}`);
      if (base.split(' ').length > 1) t.push(`Porsche ${base.split(' ').slice(0, 2).join(' ')}`);
    }
    t.push(`Porsche ${base}`);

  } else {
    if (gen) t.push(`${make} ${base} (${gen})`);
    t.push(`${make} ${base.split(' ')[0]}`);
    if (base.split(' ').length > 1) t.push(`${make} ${base.split(' ').slice(0, 2).join(' ')}`);
    t.push(`${make} ${base}`);
  }

  if (!t.includes(`${make} ${model}`)) t.push(`${make} ${model}`);
  return [...new Set(t)];
}

async function fetchWikiImage(make: string, model: string): Promise<string | null> {
  const titles = getWikiTitles(make, model);
  for (const title of titles) {
    try {
      const res = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`
      );
      const data = await res.json();
      if (data.thumbnail?.source) {
        return data.thumbnail.source.replace(/\/\d+px-/, '/400px-');
      }
    } catch { /* try next title */ }
  }
  return null;
}

interface CarListItemProps {
  item: CarType;
  isSelected: boolean;
  onPress: () => void;
  onImageResolved?: (url: string) => void;
}

function CarListItem({ item, isSelected, onPress, onImageResolved }: CarListItemProps) {
  const key = `${item.make}-${item.model}`;
  const [imageUri, setImageUri] = useState(wikiImageCache.get(key) ?? item.image);

  useEffect(() => {
    if (wikiImageCache.has(key)) {
      const cached = wikiImageCache.get(key)!;
      setImageUri(cached);
      onImageResolved?.(cached);
      return;
    }
    let cancelled = false;
    fetchWikiImage(item.make, item.model).then(url => {
      if (!cancelled && url) {
        wikiImageCache.set(key, url);
        setImageUri(url);
        onImageResolved?.(url);
      }
    });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <TouchableOpacity
      style={[styles.carItem, isSelected && styles.carItemSelected]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Image
        source={{ uri: imageUri }}
        style={styles.carImage}
        contentFit="cover"
        transition={300}
      />
      <View style={styles.carInfo}>
        <Text style={styles.carMake}>{item.make}</Text>
        <Text style={styles.carModel}>{item.model}</Text>
        <Text style={styles.carYear}>{item.year}</Text>
      </View>
      {isSelected && (
        <View style={styles.carCheck}>
          <Check size={18} color={Colors.background} />
        </View>
      )}
    </TouchableOpacity>
  );
}

// Self-contained SVG fake-map animation for the onboarding intro screen.
// No real location — looks like a city grid with a route that follows the streets exactly.
// Cubic ease-in-out, plays once only.
const ONBOARDING_MAP_HTML = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<style>
* { margin:0; padding:0; }
body { background:#0D0D0D; overflow:hidden; }
svg { width:100vw; height:100vh; display:block; }
</style>
</head>
<body>
<svg viewBox="0 0 400 420" preserveAspectRatio="xMidYMid slice">
<defs>
  <filter id="fg" x="-80%" y="-80%" width="260%" height="260%">
    <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="b"/>
    <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
</defs>

<!-- Background -->
<rect width="400" height="420" fill="#0D0D0D"/>

<!-- City blocks (roads are the gaps between blocks, main roads drawn on top) -->
<rect x="0"   y="0"   width="92"  height="74"  fill="#161616"/>
<rect x="102" y="0"   width="82"  height="74"  fill="#161616"/>
<rect x="194" y="0"   width="31"  height="74"  fill="#161616"/>
<rect x="247" y="0"   width="78"  height="74"  fill="#161616"/>
<rect x="335" y="0"   width="65"  height="74"  fill="#161616"/>

<rect x="0"   y="84"  width="92"  height="97"  fill="#161616"/>
<rect x="102" y="84"  width="82"  height="97"  fill="#161616"/>
<rect x="194" y="84"  width="31"  height="97"  fill="#161616"/>
<rect x="247" y="84"  width="78"  height="97"  fill="#161616"/>
<rect x="335" y="84"  width="65"  height="97"  fill="#161616"/>

<rect x="0"   y="215" width="92"  height="93"  fill="#161616"/>
<rect x="102" y="215" width="82"  height="93"  fill="#161616"/>
<rect x="194" y="215" width="31"  height="93"  fill="#161616"/>
<rect x="247" y="215" width="78"  height="93"  fill="#161616"/>
<rect x="335" y="215" width="65"  height="93"  fill="#161616"/>

<rect x="0"   y="318" width="92"  height="102" fill="#161616"/>
<rect x="102" y="318" width="82"  height="102" fill="#161616"/>
<rect x="194" y="318" width="31"  height="102" fill="#161616"/>
<rect x="247" y="318" width="78"  height="102" fill="#161616"/>
<rect x="335" y="318" width="65"  height="102" fill="#161616"/>

<!-- Minor street grid lines -->
<line x1="0" y1="79"  x2="400" y2="79"  stroke="#181818" stroke-width="1.5"/>
<line x1="0" y1="313" x2="400" y2="313" stroke="#181818" stroke-width="1.5"/>
<line x1="97"  y1="0" x2="97"  y2="420" stroke="#181818" stroke-width="1.5"/>
<line x1="189" y1="0" x2="189" y2="420" stroke="#181818" stroke-width="1.5"/>
<line x1="330" y1="0" x2="330" y2="420" stroke="#181818" stroke-width="1.5"/>

<!-- Main boulevard (center y=200, height=28) -->
<rect x="0" y="186" width="400" height="28" fill="#1C1C1C"/>
<!-- Main vertical road (center x=238, width=24) -->
<rect x="226" y="0" width="24" height="420" fill="#1C1C1C"/>

<!-- Dashed center lines on main roads -->
<line x1="0" y1="200" x2="400" y2="200" stroke="#252525" stroke-width="1" stroke-dasharray="12,8"/>
<line x1="238" y1="0" x2="238" y2="420" stroke="#252525" stroke-width="1" stroke-dasharray="12,8"/>

<!-- Route: glow layer (behind) and solid layer (front) -->
<g id="rg" filter="url(#fg)"/>
<g id="rs"/>

<!-- Start marker -->
<circle cx="22" cy="200" r="5" fill="#41BC8B" stroke="white" stroke-width="1.5"/>
<!-- Car glow + dot -->
<circle id="cg" cx="22" cy="200" r="12" fill="white" opacity="0.12" filter="url(#fg)"/>
<circle id="cd" cx="22" cy="200" r="6.5" fill="white"/>
</svg>

<script>
// Route exactly on streets:
//   → along main boulevard (y=200) from left to intersection
//   ↓ turn south on vertical road (x=238) to bottom
var WP=[{x:22,y:200},{x:238,y:200},{x:238,y:415}];
var SP=[35,158,42]; // km/h: slow start, peak at intersection, slow end

function col(s){return s<=60?'#41BC8B':s<=100?'#F5C542':s<=160?'#FF8C00':'#FF4D4D';}

var segs=[],tot=0;
for(var i=0;i<WP.length-1;i++){
  var dx=WP[i+1].x-WP[i].x,dy=WP[i+1].y-WP[i].y,L=Math.sqrt(dx*dx+dy*dy);
  segs.push({a:WP[i],b:WP[i+1],L:L,sa:SP[i],sb:SP[i+1]});
  tot+=L;
}

function samp(d){
  d=Math.max(0,Math.min(d,tot));
  var ac=0;
  for(var i=0;i<segs.length;i++){
    if(d<=ac+segs[i].L){
      var t=(d-ac)/segs[i].L;
      return{x:segs[i].a.x+t*(segs[i].b.x-segs[i].a.x),
             y:segs[i].a.y+t*(segs[i].b.y-segs[i].a.y),
             s:segs[i].sa+t*(segs[i].sb-segs[i].sa)};
    }
    ac+=segs[i].L;
  }
  return{x:WP[WP.length-1].x,y:WP[WP.length-1].y,s:SP[SP.length-1]};
}

// Pre-compute 80 steps along the route
var N=80,step=tot/N,pts=[];
for(var i=0;i<=N;i++) pts.push(samp(i*step));

var NS='http://www.w3.org/2000/svg';
var rg=document.getElementById('rg'),rs=document.getElementById('rs');
var gls=[],sls=[];

for(var i=0;i<N;i++){
  var g=document.createElementNS(NS,'line');
  g.setAttribute('x1',pts[i].x);  g.setAttribute('y1',pts[i].y);
  g.setAttribute('x2',pts[i+1].x);g.setAttribute('y2',pts[i+1].y);
  g.setAttribute('stroke',col(pts[i].s));
  g.setAttribute('stroke-width','10');
  g.setAttribute('stroke-linecap','round');
  g.setAttribute('opacity','0');
  rg.appendChild(g);gls.push(g);

  var s=document.createElementNS(NS,'line');
  s.setAttribute('x1',pts[i].x);  s.setAttribute('y1',pts[i].y);
  s.setAttribute('x2',pts[i+1].x);s.setAttribute('y2',pts[i+1].y);
  s.setAttribute('stroke',col(pts[i].s));
  s.setAttribute('stroke-width','4');
  s.setAttribute('stroke-linecap','round');
  s.setAttribute('opacity','0');
  rs.appendChild(s);sls.push(s);
}

var cd=document.getElementById('cd'),cg=document.getElementById('cg');

// Cubic ease-in-out: slow → fast → slow
function ease(t){return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;}

var t0=null,DUR=5500; // 5.5 s total, plays once
function tick(now){
  if(!t0) t0=now;
  var raw=Math.min((now-t0)/DUR,1),e=ease(raw),d=e*tot;

  for(var i=0;i<N;i++){
    var op=Math.max(0,Math.min(1,(d-i*step)/step));
    gls[i].setAttribute('opacity',op*0.22);
    sls[i].setAttribute('opacity',op*0.9);
  }

  var p=samp(d);
  cd.setAttribute('cx',p.x);cd.setAttribute('cy',p.y);
  cg.setAttribute('cx',p.x);cg.setAttribute('cy',p.y);

  if(raw<1) requestAnimationFrame(tick);
  // No loop — animation plays once only
}
requestAnimationFrame(tick);
</script>
</body>
</html>`;


export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { completeOnboarding } = useOnboarding();
  const { isAuthenticated, signInWithApple } = useAuth();

  const [currentPage, setCurrentPage] = useState(0);
  const [username, setUsername] = useState('');
  const [selectedCar, setSelectedCar] = useState<CarType | null>(null);
  const [carSearch, setCarSearch] = useState('');
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [selectedCarImage, setSelectedCarImage] = useState<string | null>(null);

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;

  const mapSlideUp = useRef(new Animated.Value(60)).current;
  const mapFade = useRef(new Animated.Value(0)).current;

  const featureAnims = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;

  const carCardAnim = useRef(new Animated.Value(0)).current;
  const usernameFieldAnim = useRef(new Animated.Value(0)).current;
  const finalAnim = useRef(new Animated.Value(0)).current;
  const finalPulse = useRef(new Animated.Value(1)).current;

  const animatePageIn = useCallback((page: number) => {
    if (page === 0) {
      mapFade.setValue(0);
      mapSlideUp.setValue(60);
      Animated.parallel([
        Animated.timing(mapFade, { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.timing(mapSlideUp, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]).start();
    } else if (page === 1) {
      featureAnims.forEach(a => a.setValue(0));
      Animated.stagger(120, featureAnims.map(a =>
        Animated.spring(a, { toValue: 1, tension: 60, friction: 8, useNativeDriver: true })
      )).start();
    } else if (page === 2) {
      carCardAnim.setValue(0);
      Animated.spring(carCardAnim, { toValue: 1, tension: 50, friction: 8, useNativeDriver: true }).start();
    } else if (page === 3) {
      usernameFieldAnim.setValue(0);
      Animated.spring(usernameFieldAnim, { toValue: 1, tension: 50, friction: 8, useNativeDriver: true }).start();
    } else if (page === 4) {
      finalAnim.setValue(0);
      Animated.spring(finalAnim, { toValue: 1, tension: 40, friction: 7, useNativeDriver: true }).start();
      Animated.loop(
        Animated.sequence([
          Animated.timing(finalPulse, { toValue: 1.05, duration: 1200, useNativeDriver: true }),
          Animated.timing(finalPulse, { toValue: 1, duration: 1200, useNativeDriver: true }),
        ])
      ).start();
    }
  }, [mapFade, mapSlideUp, featureAnims, carCardAnim, usernameFieldAnim, finalAnim, finalPulse]);

  useEffect(() => {
    animatePageIn(0);
  }, [animatePageIn]);

  const goToPage = useCallback((page: number) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    Animated.timing(fadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }).start(() => {
      setCurrentPage(page);
      animatePageIn(page);
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    });
  }, [fadeAnim, animatePageIn]);

  const handleAppleSignIn = useCallback(async () => {
    setIsSigningIn(true);
    const result = await signInWithApple();
    setIsSigningIn(false);

    if (result.success) {
      goToPage(1);
    }
  }, [signInWithApple, goToPage]);

  const handleNext = useCallback(() => {
    if (currentPage < TOTAL_PAGES - 1) {
      goToPage(currentPage + 1);
    }
  }, [currentPage, goToPage]);

  const handleComplete = useCallback(() => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    const key = selectedCar ? `${selectedCar.make}-${selectedCar.model}` : null;
    const carImageUrl = key
      ? (wikiImageCache.get(key) ?? selectedCar?.image)
      : undefined;
    completeOnboarding(
      username || 'Driver',
      selectedCar ? `${selectedCar.make} ${selectedCar.model}` : null,
      carImageUrl,
    );
    router.replace('/');
  }, [username, selectedCar, completeOnboarding, router]);

  const handleButtonPress = useCallback(() => {
    Animated.sequence([
      Animated.timing(buttonScale, { toValue: 0.95, duration: 60, useNativeDriver: true }),
      Animated.timing(buttonScale, { toValue: 1, duration: 60, useNativeDriver: true }),
    ]).start();
  }, [buttonScale]);

  const filteredCars = useMemo(() => {
    if (!carSearch.trim()) return popularCars;

    // Normalize common abbreviations so "vw" finds Volkswagen, "merc" finds Mercedes etc.
    const normalized = carSearch
      .toLowerCase()
      .replace(/\bvw\b/g, 'volkswagen')
      .replace(/\bmerc(?:edes)?\b/g, 'mercedes')
      .replace(/\bamg\b/g, 'amg')
      .trim();

    // Split into tokens — every token must appear somewhere in make+model+year
    const tokens = normalized.split(/\s+/).filter(Boolean);

    return cars.filter(c => {
      const haystack = `${c.make} ${c.model} ${c.year}`.toLowerCase();
      return tokens.every(t => haystack.includes(t));
    }).slice(0, 30);
  }, [carSearch]);

  const renderMapScreen = () => {
    const mapH = height * 0.42;

    let mapContent: React.ReactNode;
    if (Platform.OS === 'web') {
      mapContent = (
        <iframe
          srcDoc={ONBOARDING_MAP_HTML}
          style={{ width: '100%', height: '100%', border: 'none' } as React.CSSProperties}
          title="route-animation"
        />
      );
    } else {
      const WebViewNative = require('react-native-webview').WebView;
      mapContent = (
        <WebViewNative
          source={{ html: ONBOARDING_MAP_HTML }}
          style={{ flex: 1 }}
          scrollEnabled={false}
          bounces={false}
          javaScriptEnabled
          domStorageEnabled
          originWhitelist={['*']}
          mixedContentMode="always"
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
        />
      );
    }

    return (
      <Animated.View style={[styles.pageContent, { opacity: mapFade, transform: [{ translateY: mapSlideUp }] }]}>
        <View style={[styles.mapContainer, { height: mapH }]}>
          {mapContent}
        </View>

        <View style={styles.ctaSection}>
          <Text style={styles.heroTitle}>SPEEDPILOT</Text>
          <Text style={styles.heroSubtitle}>Track every drive.{'\n'}Own every road.</Text>
        </View>
      </Animated.View>
    );
  };

  const features = [
    { icon: <Gauge size={24} color={Colors.accent} />, title: 'Live Speed', desc: 'Real-time km/h tracking with precision GPS' },
    { icon: <TrendingUp size={24} color={Colors.accent} />, title: 'Top Speed', desc: 'Record and compare your fastest moments' },
    { icon: <Route size={24} color={Colors.accent} />, title: 'Route Map', desc: 'Color-coded routes by speed segments' },
    { icon: <Timer size={24} color={Colors.accent} />, title: 'Performance', desc: 'Braking analysis & efficiency scoring' },
  ];

  const renderValueScreen = () => (
    <View style={styles.pageContent}>
      <View style={styles.valueHeader}>
        <Text style={styles.valueLabel}>WHAT YOU GET</Text>
        <Text style={styles.valueTitle}>Built for{'\n'}drivers who care.</Text>
      </View>

      <View style={styles.featuresGrid}>
        {features.map((feature, i) => (
          <Animated.View
            key={i}
            style={[
              styles.featureCard,
              {
                opacity: featureAnims[i],
                transform: [{
                  translateY: featureAnims[i].interpolate({
                    inputRange: [0, 1],
                    outputRange: [30, 0],
                  }),
                }],
              },
            ]}
          >
            <View style={styles.featureIconWrap}>
              {feature.icon}
            </View>
            <View style={styles.featureText}>
              <Text style={styles.featureTitle}>{feature.title}</Text>
              <Text style={styles.featureDesc}>{feature.desc}</Text>
            </View>
          </Animated.View>
        ))}
      </View>
    </View>
  );

  const renderCarItem = useCallback(({ item }: { item: CarType }) => {
    const isSelected = selectedCar?.id === item.id;
    return (
      <CarListItem
        item={item}
        isSelected={isSelected}
        onPress={() => {
          if (Platform.OS !== 'web') {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          }
          const nowSelected = !isSelected;
          setSelectedCar(nowSelected ? item : null);
          if (nowSelected) {
            // Use already-cached image or item.image as starting point
            const key = `${item.make}-${item.model}`;
            setSelectedCarImage(wikiImageCache.get(key) ?? item.image);
          } else {
            setSelectedCarImage(null);
          }
          Keyboard.dismiss();
        }}
        onImageResolved={(url) => {
          // If this is the currently selected car, update the preview too
          if (selectedCar?.id === item.id) {
            setSelectedCarImage(url);
          }
        }}
      />
    );
  }, [selectedCar]);

  const renderCarScreen = () => (
    <Animated.View
      style={[
        styles.pageContent,
        {
          opacity: carCardAnim,
          transform: [{
            translateY: carCardAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [40, 0],
            }),
          }],
        },
      ]}
    >
      <View style={styles.carHeader}>
        <Text style={styles.valueLabel}>YOUR RIDE</Text>
        <Text style={styles.carTitle}>Select your car</Text>
      </View>

      <View style={styles.searchContainer}>
        <Search size={18} color={Colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search brand or model..."
          placeholderTextColor={Colors.textMuted}
          value={carSearch}
          onChangeText={setCarSearch}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>

      <FlatList
        data={filteredCars}
        renderItem={renderCarItem}
        keyExtractor={(item) => item.id}
        style={styles.carList}
        contentContainerStyle={styles.carListContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />
    </Animated.View>
  );

  const renderUsernameScreen = () => (
    <Animated.View
      style={[
        styles.pageContent,
        {
          opacity: usernameFieldAnim,
          transform: [{
            translateY: usernameFieldAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [40, 0],
            }),
          }],
        },
      ]}
    >
      <View style={styles.usernameSection}>
        <Text style={styles.valueLabel}>IDENTITY</Text>
        <Text style={styles.usernameTitle}>Choose your{'\n'}driver name</Text>
        <Text style={styles.usernameDesc}>This is how others will see you on the leaderboard.</Text>

        <View style={styles.usernameInputWrap}>
          <TextInput
            style={styles.usernameInput}
            placeholder="Enter username"
            placeholderTextColor={Colors.textMuted}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={20}
            testID="username-input"
          />
          <Text style={styles.charCount}>{username.length}/20</Text>
        </View>

        {username.length > 0 && (
          <View style={styles.previewCard}>
            {selectedCar && selectedCarImage ? (
              <Image
                source={{ uri: selectedCarImage }}
                style={styles.previewAvatarImage}
                contentFit="cover"
                transition={300}
              />
            ) : (
              <View style={styles.previewAvatar}>
                <Text style={styles.previewAvatarText}>
                  {username.charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            <View>
              <Text style={styles.previewName}>{username}</Text>
              {selectedCar && (
                <Text style={styles.previewCar}>{selectedCar.make} {selectedCar.model}</Text>
              )}
            </View>
          </View>
        )}
      </View>
    </Animated.View>
  );

  const renderFinalScreen = () => (
    <Animated.View
      style={[
        styles.pageContent,
        styles.finalContent,
        {
          opacity: finalAnim,
          transform: [{
            scale: finalAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [0.9, 1],
            }),
          }],
        },
      ]}
    >
      <Animated.View style={[styles.finalIconWrap, { transform: [{ scale: finalPulse }] }]}>
        <View style={styles.finalIconInner}>
          <Zap size={48} color={Colors.background} fill={Colors.background} />
        </View>
      </Animated.View>

      <Text style={styles.finalTitle}>You{"'"}re all set,{'\n'}{username || 'Driver'}.</Text>
      <Text style={styles.finalDesc}>
        Start your first trip and see what{'\n'}your drive really looks like.
      </Text>

      {selectedCar && (
        <View style={styles.finalCarBadge}>
          <Car size={14} color={Colors.accent} />
          <Text style={styles.finalCarText}>{selectedCar.make} {selectedCar.model}</Text>
        </View>
      )}
    </Animated.View>
  );

  const pages = [renderMapScreen, renderValueScreen, renderCarScreen, renderUsernameScreen, renderFinalScreen];

  const canProceed = () => {
    if (currentPage === 3 && username.trim().length === 0) return false;
    return true;
  };

  const getButtonText = () => {
    if (currentPage === 0) return 'Get Started';
    if (currentPage === 2) return selectedCar ? 'Continue' : 'Skip';
    if (currentPage === TOTAL_PAGES - 1) return 'Start Driving';
    return 'Continue';
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.inner, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        {currentPage > 0 && currentPage < TOTAL_PAGES - 1 && (
          <View style={styles.progressBar}>
            {Array.from({ length: TOTAL_PAGES }).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.progressDot,
                  i <= currentPage && styles.progressDotActive,
                  i === currentPage && styles.progressDotCurrent,
                ]}
              />
            ))}
          </View>
        )}

        <Animated.View style={[styles.pageWrapper, { opacity: fadeAnim }]}>
          {pages[currentPage]()}
        </Animated.View>

        <View style={styles.bottomArea}>
          {isSigningIn ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color={Colors.accent} size="small" />
              <Text style={styles.loadingText}>Signing in...</Text>
            </View>
          ) : (
            <Animated.View style={{ transform: [{ scale: buttonScale }], width: '100%' }}>
              <TouchableOpacity
                style={[
                  styles.ctaButton,
                  currentPage === TOTAL_PAGES - 1 && styles.ctaButtonFinal,
                  !canProceed() && styles.ctaButtonDisabled,
                ]}
                onPress={() => {
                  handleButtonPress();
                  if (currentPage === TOTAL_PAGES - 1) {
                    handleComplete();
                  } else {
                    handleNext();
                  }
                }}
                disabled={!canProceed()}
                activeOpacity={0.8}
                testID="onboarding-cta"
              >
                <Text style={[
                  styles.ctaText,
                  currentPage === TOTAL_PAGES - 1 && styles.ctaTextFinal,
                ]}>
                  {getButtonText()}
                </Text>
                {currentPage < TOTAL_PAGES - 1 && currentPage !== 0 && (
                  <ChevronRight size={20} color={Colors.background} />
                )}
              </TouchableOpacity>
            </Animated.View>
          )}

          {currentPage > 0 && currentPage < TOTAL_PAGES - 1 && (
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => goToPage(currentPage - 1)}
              activeOpacity={0.6}
            >
              <Text style={styles.backText}>Back</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  inner: {
    flex: 1,
    paddingHorizontal: 24,
  },
  progressBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  progressDot: {
    width: 24,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: Colors.surfaceBorder,
  },
  progressDotActive: {
    backgroundColor: Colors.textMuted,
  },
  progressDotCurrent: {
    backgroundColor: Colors.accent,
    width: 32,
  },
  pageWrapper: {
    flex: 1,
  },
  pageContent: {
    flex: 1,
    justifyContent: 'center',
  },
  mapContainer: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    position: 'relative',
  },
  ctaSection: {
    marginTop: 32,
    alignItems: 'center',
  },
  heroTitle: {
    fontSize: 38,
    fontWeight: '900',
    color: Colors.text,
    letterSpacing: 4,
    textAlign: 'center',
  },
  heroSubtitle: {
    fontSize: 18,
    fontWeight: '400',
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 26,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 60,
  },
  loadingText: {
    fontSize: 15,
    color: Colors.textSecondary,
  },
  valueHeader: {
    marginBottom: 32,
  },
  valueLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.accent,
    letterSpacing: 3,
    marginBottom: 12,
  },
  valueTitle: {
    fontSize: 32,
    fontWeight: '800',
    color: Colors.text,
    lineHeight: 40,
  },
  featuresGrid: {
    gap: 12,
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  featureIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: Colors.surfaceLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  featureText: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 3,
  },
  featureDesc: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  carHeader: {
    marginBottom: 20,
  },
  carTitle: {
    fontSize: 32,
    fontWeight: '800',
    color: Colors.text,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: Colors.text,
    marginLeft: 10,
    padding: 0,
  },
  carList: {
    flex: 1,
  },
  carListContent: {
    gap: 10,
    paddingBottom: 16,
  },
  carItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  carItemSelected: {
    borderColor: Colors.accent,
    backgroundColor: 'rgba(65, 188, 139, 0.08)',
  },
  carImage: {
    width: 72,
    height: 48,
    borderRadius: 8,
  },
  carInfo: {
    flex: 1,
    marginLeft: 14,
  },
  carMake: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  carModel: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
    marginTop: 2,
  },
  carYear: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  carCheck: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  usernameSection: {
    flex: 1,
    justifyContent: 'center',
  },
  usernameTitle: {
    fontSize: 32,
    fontWeight: '800',
    color: Colors.text,
    lineHeight: 40,
  },
  usernameDesc: {
    fontSize: 15,
    color: Colors.textSecondary,
    marginTop: 12,
    lineHeight: 22,
  },
  usernameInputWrap: {
    marginTop: 32,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    paddingHorizontal: 20,
    paddingVertical: 18,
    flexDirection: 'row',
    alignItems: 'center',
  },
  usernameInput: {
    flex: 1,
    fontSize: 20,
    fontWeight: '600',
    color: Colors.text,
    padding: 0,
  },
  charCount: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    marginTop: 24,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  previewAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  previewAvatarImage: {
    width: 72,
    height: 48,
    borderRadius: 10,
    marginRight: 14,
    backgroundColor: Colors.surface,
  },
  previewAvatarText: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.background,
  },
  previewName: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.text,
  },
  previewCar: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  finalContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  finalIconWrap: {
    marginBottom: 36,
  },
  finalIconInner: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  finalTitle: {
    fontSize: 34,
    fontWeight: '800',
    color: Colors.text,
    textAlign: 'center',
    lineHeight: 42,
  },
  finalDesc: {
    fontSize: 16,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 16,
    lineHeight: 24,
  },
  finalCarBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 24,
    gap: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  finalCarText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
  },
  bottomArea: {
    alignItems: 'center',
    paddingTop: 16,
  },
  ctaButton: {
    width: '100%',
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.text,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  ctaButtonFinal: {
    backgroundColor: Colors.accent,
  },
  ctaButtonDisabled: {
    opacity: 0.3,
  },
  ctaText: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.background,
    letterSpacing: 0.5,
  },
  ctaTextFinal: {
    color: Colors.background,
  },
  backButton: {
    paddingVertical: 14,
  },
  backText: {
    fontSize: 15,
    color: Colors.textMuted,
    fontWeight: '500',
  },
});
