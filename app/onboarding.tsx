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

// Self-contained SVG fake-map animation — Autobahn S-curve, zoomed out.
// Dense city fabric via SVG pattern, S-curve highway bottom-left → top-right.
// Smooth RGB color gradient across all 5 speed zones. Cubic easing, plays once.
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
  <!-- Fine city-block grid (zoomed-out look: 22px blocks, 5px roads) -->
  <pattern id="cp" x="0" y="0" width="27" height="27" patternUnits="userSpaceOnUse">
    <rect width="27" height="27" fill="#0D0D0D"/>
    <rect x="1" y="1" width="22" height="22" fill="#1A1A1A"/>
  </pattern>
  <!-- Glow filter (applied to the whole glow group, one blur pass) -->
  <filter id="fg" x="-100%" y="-100%" width="300%" height="300%">
    <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="b"/>
    <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
</defs>

<!-- Background -->
<rect width="400" height="420" fill="#0D0D0D"/>
<!-- Dense city fabric -->
<rect width="400" height="420" fill="url(#cp)"/>

<!-- Larger district blocks (industrial / commercial zones) -->
<rect x="0"   y="310" width="110" height="110" fill="#151515" opacity="0.8"/>
<rect x="270" y="0"   width="130" height="70"  fill="#151515" opacity="0.7"/>
<rect x="310" y="240" width="90"  height="90"  fill="#151515" opacity="0.7"/>

<!-- Major city arterials (horizontal + vertical boulevards) -->
<line x1="0" y1="130" x2="400" y2="130" stroke="#0D0D0D" stroke-width="8"/>
<line x1="0" y1="320" x2="400" y2="320" stroke="#0D0D0D" stroke-width="6"/>
<line x1="115" y1="0" x2="115" y2="420" stroke="#0D0D0D" stroke-width="7"/>
<line x1="305" y1="0" x2="305" y2="420" stroke="#0D0D0D" stroke-width="6"/>

<!-- Parallel secondary road (gentler S-curve offset ~40px left perp) -->
<path d="M 1 360 C 131 327 186 40 346 7" stroke="#131313" stroke-width="6" fill="none" stroke-linecap="round"/>

<!-- Cross-connector roads (perpendicular to gentler S-curve at key points) -->
<!-- At t≈0.25, pt≈(116,324), perp≈(0.777,0.629), ±35px -->
<line x1="89"  y1="302" x2="143" y2="346" stroke="#111111" stroke-width="5" stroke-linecap="round"/>
<!-- At t≈0.50, pt≈(191,212), perp≈(0.848,0.530), ±35px -->
<line x1="161" y1="193" x2="221" y2="231" stroke="#111111" stroke-width="5" stroke-linecap="round"/>
<!-- At t≈0.75, pt≈(272,99), perp≈(0.734,0.679), ±35px -->
<line x1="246" y1="75"  x2="298" y2="123" stroke="#111111" stroke-width="5" stroke-linecap="round"/>

<!-- ═══ AUTOBAHN S-CURVE ═══ -->
<!-- Cubic Bezier: P0=(30,388) P1=(160,355) P2=(215,68) P3=(375,35) -->
<!-- Gentle S-bend: modest right bow in lower half, modest left bow in upper half -->
<!-- Road surface: 30px wide -->
<path d="M 30 388 C 160 355 215 68 375 35" stroke="#1B1B1B" stroke-width="30" fill="none" stroke-linecap="round"/>
<!-- Left shoulder (offset −9,−8) -->
<path d="M 21 380 C 151 347 206 60 366 27" stroke="#272727" stroke-width="1.5" fill="none"/>
<!-- Right shoulder (offset +9,+8) -->
<path d="M 39 396 C 169 363 224 76 384 43" stroke="#272727" stroke-width="1.5" fill="none"/>
<!-- Left lane dash (offset −4,−4) -->
<path d="M 26 384 C 156 351 211 64 371 31" stroke="#212121" stroke-width="0.9" stroke-dasharray="13,9" fill="none"/>
<!-- Right lane dash (offset +4,+4) -->
<path d="M 34 392 C 164 359 219 72 379 39" stroke="#212121" stroke-width="0.9" stroke-dasharray="13,9" fill="none"/>
<!-- Median strip -->
<path d="M 30 388 C 160 355 215 68 375 35" stroke="#0F0F0F" stroke-width="3" fill="none"/>

<!-- Exit ramp at t≈0.33, from (140,290), curves right toward city -->
<path d="M 140 290 C 165 316 190 340 210 365" stroke="#151515" stroke-width="7" fill="none" stroke-linecap="round"/>
<!-- On-ramp merging in at t≈0.67, point (244,131), comes from upper-left -->
<path d="M 200 80 C 220 105 234 118 244 131" stroke="#151515" stroke-width="7" fill="none" stroke-linecap="round"/>

<!-- Route glow layer (behind, blurred as group) -->
<g id="rg" filter="url(#fg)"></g>
<!-- Route solid layer (front) -->
<g id="rs"></g>

<!-- Start marker -->
<circle cx="30" cy="388" r="4.5" fill="#41BC8B" stroke="white" stroke-width="1.5"/>
<!-- Car glow + dot -->
<circle id="cg" cx="30" cy="388" r="12" fill="white" opacity="0.1" filter="url(#fg)"/>
<circle id="cd" cx="30" cy="388" r="6"  fill="white"/>
</svg>

<script>
// S-curve Bezier highway: P0=(30,388) P1=(160,355) P2=(215,68) P3=(375,35)
// Gentle S-bend — modest right bow lower half, modest left bow upper half
// Speed rises through all 5 color zones: green→yellow→orange→red→purple
var B=[{x:30,y:388},{x:160,y:355},{x:215,y:68},{x:375,y:35}];
var SP=[48,244]; // km/h at arc start → arc end

function lerp(a,b,t){return a+(b-a)*t;}
function sm(t){return t*t*(3-2*t);}
function speedColor(s){
  var k=[
    [0,   65,188,139],
    [80,  245,197,66],
    [130, 255,140,0],
    [175, 255,77, 77],
    [220, 168,85, 247],
  ];
  if(s<=0)   return '#41BC8B';
  if(s>=220) return '#A855F7';
  for(var i=0;i<k.length-1;i++){
    if(s<=k[i+1][0]){
      var t=sm((s-k[i][0])/(k[i+1][0]-k[i][0]));
      return 'rgb('+Math.round(lerp(k[i][1],k[i+1][1],t))+','
                   +Math.round(lerp(k[i][2],k[i+1][2],t))+','
                   +Math.round(lerp(k[i][3],k[i+1][3],t))+')';
    }
  }
  return '#A855F7';
}

// Evaluate cubic Bezier at parameter t
function bez(t){
  var mt=1-t,mt2=mt*mt,mt3=mt2*mt,t2=t*t,t3=t2*t;
  return{
    x:mt3*B[0].x+3*mt2*t*B[1].x+3*mt*t2*B[2].x+t3*B[3].x,
    y:mt3*B[0].y+3*mt2*t*B[1].y+3*mt*t2*B[2].y+t3*B[3].y
  };
}

// Build arc-length lookup table (300 segments → smooth parameterization)
var TSEGS=300,arcT=[{t:0,len:0}],cumLen=0,prev=bez(0);
for(var i=1;i<=TSEGS;i++){
  var tc=i/TSEGS,pt=bez(tc);
  var dx=pt.x-prev.x,dy=pt.y-prev.y;
  cumLen+=Math.sqrt(dx*dx+dy*dy);
  arcT.push({t:tc,len:cumLen});
  prev=pt;
}
var tot=cumLen;

// Sample by arc-length d → returns {x, y, s}
function samp(d){
  d=Math.max(0,Math.min(d,tot));
  var lo=0,hi=TSEGS;
  while(lo<hi-1){
    var mid=(lo+hi)>>1;
    if(arcT[mid].len<=d) lo=mid; else hi=mid;
  }
  var l0=arcT[lo].len,l1=arcT[hi].len;
  var tf=l1>l0?arcT[lo].t+(arcT[hi].t-arcT[lo].t)*(d-l0)/(l1-l0):arcT[lo].t;
  var p=bez(tf);
  return{x:p.x,y:p.y,s:SP[0]+(SP[1]-SP[0])*d/tot};
}

// 120 steps → smooth gradient
var N=120,step=tot/N,pts=[];
for(var i=0;i<=N;i++) pts.push(samp(i*step));

var NS='http://www.w3.org/2000/svg';
var rg=document.getElementById('rg'),rs=document.getElementById('rs');
var gls=[],sls=[];

for(var i=0;i<N;i++){
  var c=speedColor(pts[i].s);

  var g=document.createElementNS(NS,'line');
  g.setAttribute('x1',pts[i].x);  g.setAttribute('y1',pts[i].y);
  g.setAttribute('x2',pts[i+1].x);g.setAttribute('y2',pts[i+1].y);
  g.setAttribute('stroke',c);
  g.setAttribute('stroke-width','11');
  g.setAttribute('stroke-linecap','round');
  g.setAttribute('opacity','0');
  rg.appendChild(g);gls.push(g);

  var s=document.createElementNS(NS,'line');
  s.setAttribute('x1',pts[i].x);  s.setAttribute('y1',pts[i].y);
  s.setAttribute('x2',pts[i+1].x);s.setAttribute('y2',pts[i+1].y);
  s.setAttribute('stroke',c);
  s.setAttribute('stroke-width','3.5');
  s.setAttribute('stroke-linecap','round');
  s.setAttribute('opacity','0');
  rs.appendChild(s);sls.push(s);
}

var cd=document.getElementById('cd'),cg=document.getElementById('cg');

// Cubic ease-in-out: slow start → fast middle → slow end
function ease(t){return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;}

var t0=null,DUR=6000; // 6 s, plays once
function tick(now){
  if(!t0) t0=now;
  var raw=Math.min((now-t0)/DUR,1),e=ease(raw),d=e*tot;

  for(var i=0;i<N;i++){
    var op=Math.max(0,Math.min(1,(d-i*step)/step));
    gls[i].setAttribute('opacity',op*0.2);
    sls[i].setAttribute('opacity',op*0.9);
  }

  var p=samp(d);
  cd.setAttribute('cx',p.x);cd.setAttribute('cy',p.y);
  cg.setAttribute('cx',p.x);cg.setAttribute('cy',p.y);

  if(raw<1) requestAnimationFrame(tick);
  // No loop — plays once only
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
