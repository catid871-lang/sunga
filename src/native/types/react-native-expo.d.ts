/**
 * Déclarations TypeScript locales pour permettre la vérification statique complète
 * des écrans React Native + Expo dans ce workspace sans altérer package.json ni tsconfig.json.
 * Dans un projet Expo natif, ces types proviennent directement des paquets installés.
 */
declare module 'react-native' {
  import type * as React from 'react';

  export type Falsy = undefined | null | false;
  export interface RecursiveArray<T> extends Array<T | Falsy | RecursiveArray<T>> {}
  export type StyleProp<T> = T | Falsy | RecursiveArray<T>;

  export type TransformEntry =
    | { translateX: number }
    | { translateY: number }
    | { scale: number }
    | { scaleX: number }
    | { scaleY: number }
    | { rotate: string };

  export interface ViewStyle {
    flex?: number;
    flexGrow?: number;
    flexShrink?: number;
    flexDirection?: 'row' | 'column' | 'row-reverse' | 'column-reverse';
    flexWrap?: 'wrap' | 'nowrap' | 'wrap-reverse';
    alignItems?: 'flex-start' | 'flex-end' | 'center' | 'stretch' | 'baseline';
    justifyContent?:
      | 'flex-start'
      | 'flex-end'
      | 'center'
      | 'space-between'
      | 'space-around'
      | 'space-evenly';
    alignSelf?: 'auto' | 'flex-start' | 'flex-end' | 'center' | 'stretch';
    position?: 'relative' | 'absolute';
    top?: number | string;
    right?: number | string;
    bottom?: number | string;
    left?: number | string;
    width?: number | string;
    height?: number | string;
    minHeight?: number | string;
    minWidth?: number | string;
    maxWidth?: number | string;
    maxHeight?: number | string;
    padding?: number;
    paddingHorizontal?: number;
    paddingVertical?: number;
    paddingTop?: number;
    paddingBottom?: number;
    paddingLeft?: number;
    paddingRight?: number;
    margin?: number;
    marginTop?: number;
    marginBottom?: number;
    marginLeft?: number;
    marginRight?: number;
    marginHorizontal?: number;
    marginVertical?: number;
    gap?: number;
    rowGap?: number;
    columnGap?: number;
    backgroundColor?: string;
    borderColor?: string;
    borderTopColor?: string;
    borderBottomColor?: string;
    borderLeftColor?: string;
    borderRightColor?: string;
    borderWidth?: number;
    borderTopWidth?: number;
    borderBottomWidth?: number;
    borderRightWidth?: number;
    borderRadius?: number;
    overflow?: 'visible' | 'hidden' | 'scroll';
    opacity?: number;
    shadowColor?: string;
    shadowOffset?: { width: number; height: number };
    shadowOpacity?: number;
    shadowRadius?: number;
    elevation?: number;
    transform?: TransformEntry[];
    zIndex?: number;
  }

  export interface TextStyle extends ViewStyle {
    color?: string;
    fontFamily?: string;
    fontSize?: number;
    fontWeight?: '400' | '500' | '600' | '700' | 'normal' | 'bold';
    lineHeight?: number;
    letterSpacing?: number;
    textAlign?: 'auto' | 'left' | 'right' | 'center' | 'justify';
    textDecorationLine?: 'none' | 'underline' | 'line-through';
  }

  export interface ImageStyle extends ViewStyle {}

  export interface AccessibilityProps {
    accessible?: boolean;
    accessibilityLabel?: string;
    accessibilityHint?: string;
    accessibilityRole?: 'none' | 'button' | 'link' | 'header' | 'text' | 'alert' | 'image' | 'tab' | 'radio' | 'radiogroup' | 'checkbox';
    accessibilityLiveRegion?: 'none' | 'polite' | 'assertive';
    accessibilityState?: {
      disabled?: boolean;
      busy?: boolean;
      selected?: boolean;
      checked?: boolean;
    };
    importantForAccessibility?: 'auto' | 'yes' | 'no' | 'no-hide-descendants';
  }

  export interface ViewProps extends AccessibilityProps {
    style?: StyleProp<ViewStyle>;
    children?: React.ReactNode;
    pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only';
    testID?: string;
  }

  export interface TextProps extends AccessibilityProps {
    style?: StyleProp<TextStyle>;
    children?: React.ReactNode;
    numberOfLines?: number;
    allowFontScaling?: boolean;
  }

  export interface TextInputProps extends AccessibilityProps {
    style?: StyleProp<TextStyle>;
    value?: string;
    onChangeText?: (text: string) => void;
    onFocus?: () => void;
    onBlur?: () => void;
    onSubmitEditing?: () => void;
    placeholder?: string;
    placeholderTextColor?: string;
    keyboardType?: 'default' | 'number-pad' | 'phone-pad' | 'email-address' | 'numeric';
    secureTextEntry?: boolean;
    autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
    autoCorrect?: boolean;
    autoComplete?: string;
    textContentType?: string;
    returnKeyType?: 'done' | 'next' | 'go' | 'send' | 'search';
    maxLength?: number;
    editable?: boolean;
    multiline?: boolean;
    numberOfLines?: number;
    selectionColor?: string;
    ref?: React.Ref<TextInput>;
  }

  export interface PressableProps extends AccessibilityProps {
    style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
    children?: React.ReactNode | ((state: { pressed: boolean }) => React.ReactNode);
    onPress?: () => void;
    onPressIn?: () => void;
    onPressOut?: () => void;
    disabled?: boolean;
    hitSlop?: number | { top?: number; bottom?: number; left?: number; right?: number };
    android_ripple?: { color?: string; borderless?: boolean };
  }

  export interface NativeScrollEvent {
    contentInset?: { top: number; left: number; bottom: number; right: number };
    contentOffset: { x: number; y: number };
    contentSize: { width: number; height: number };
    layoutMeasurement: { width: number; height: number };
  }

  export interface NativeSyntheticEvent<T> {
    nativeEvent: T;
  }

  export interface ScrollViewProps extends ViewProps {
    contentContainerStyle?: StyleProp<ViewStyle>;
    keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
    showsVerticalScrollIndicator?: boolean;
    showsHorizontalScrollIndicator?: boolean;
    horizontal?: boolean;
    bounces?: boolean;
    onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
    scrollEventThrottle?: number;
    ref?: React.Ref<any>;
    onContentSizeChange?: (w: number, h: number) => void;
  }

  export interface SwitchProps extends AccessibilityProps {
    value?: boolean;
    onValueChange?: (value: boolean) => void;
    trackColor?: { false?: string; true?: string };
    thumbColor?: string;
  }

  export const Switch: React.FC<SwitchProps>;

  export interface KeyboardAvoidingViewProps extends ViewProps {
    behavior?: 'height' | 'position' | 'padding';
    keyboardVerticalOffset?: number;
  }

  export interface ModalProps {
    visible?: boolean;
    transparent?: boolean;
    animationType?: 'none' | 'slide' | 'fade';
    onRequestClose?: () => void;
    children?: React.ReactNode;
  }

  export interface ActivityIndicatorProps extends ViewProps {
    size?: 'small' | 'large' | number;
    color?: string;
    animating?: boolean;
  }

  export interface StatusBarProps {
    barStyle?: 'default' | 'light-content' | 'dark-content';
    backgroundColor?: string;
    translucent?: boolean;
  }

  export interface ImageProps extends AccessibilityProps {
    source: { uri: string } | number;
    style?: StyleProp<ImageStyle>;
    resizeMode?: 'cover' | 'contain' | 'stretch' | 'repeat' | 'center';
    onError?: () => void;
    onLoad?: () => void;
  }

  export const View: React.FC<ViewProps>;
  export const Text: React.FC<TextProps>;
  export const Image: React.FC<ImageProps>;
  export class TextInput extends React.Component<TextInputProps> {
    focus(): void;
    blur(): void;
  }
  export const Pressable: React.FC<PressableProps>;
  export const ScrollView: React.FC<ScrollViewProps>;
  export const KeyboardAvoidingView: React.FC<KeyboardAvoidingViewProps>;
  export const Modal: React.FC<ModalProps>;
  export const ActivityIndicator: React.FC<ActivityIndicatorProps>;
  export const StatusBar: React.FC<StatusBarProps>;

  export function FlatList<T>(props: {
    data: readonly T[];
    keyExtractor: (item: T, index: number) => string;
    renderItem: (info: { item: T; index: number }) => React.ReactElement | null;
    style?: StyleProp<ViewStyle>;
    contentContainerStyle?: StyleProp<ViewStyle>;
    horizontal?: boolean;
    showsHorizontalScrollIndicator?: boolean;
    snapToInterval?: number;
    decelerationRate?: 'fast' | 'normal' | number;
    ItemSeparatorComponent?: React.ComponentType;
  }): React.ReactElement;

  export const Platform: {
    OS: 'ios' | 'android' | 'web';
    Version: number | string;
    select: <T>(specifics: { ios?: T; android?: T; default?: T }) => T;
  };

  export const Keyboard: {
    dismiss: () => void;
  };

  export function useWindowDimensions(): {
    width: number;
    height: number;
    scale: number;
    fontScale: number;
  };

  export const StyleSheet: {
    create<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(styles: T): T;
    absoluteFillObject: ViewStyle;
  };
}

declare module 'react-native-safe-area-context' {
  import type * as React from 'react';
  import type { ViewProps } from 'react-native';

  export interface SafeAreaViewProps extends ViewProps {
    edges?: Array<'top' | 'right' | 'bottom' | 'left'>;
  }
  export const SafeAreaView: React.FC<SafeAreaViewProps>;
  export function useSafeAreaInsets(): { top: number; right: number; bottom: number; left: number };
}

declare module 'expo-linear-gradient' {
  import type * as React from 'react';
  import type { ViewProps } from 'react-native';

  export interface LinearGradientProps extends ViewProps {
    colors: readonly string[];
    locations?: readonly number[];
    start?: { x: number; y: number };
    end?: { x: number; y: number };
  }
  export const LinearGradient: React.FC<LinearGradientProps>;
}

declare module 'react-native-reanimated' {
  import type * as React from 'react';
  import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

  export interface SharedValue<T> {
    value: T;
  }
  export function useSharedValue<T>(initialValue: T): SharedValue<T>;
  export function useAnimatedStyle(
    updater: () => ViewStyle,
    deps?: unknown[],
  ): StyleProp<ViewStyle>;
  export function withTiming(
    toValue: number,
    config?: { duration?: number; easing?: unknown },
    callback?: (finished?: boolean) => void,
  ): number;
  export function withDelay(delayMs: number, nextAnimation: number): number;
  export function withSpring(
    toValue: number,
    config?: { damping?: number; stiffness?: number; mass?: number },
  ): number;
  export function withRepeat(animation: number, numberOfReps?: number, reverse?: boolean): number;
  export function withSequence(...animations: number[]): number;
  export function interpolateColor(
    value: number,
    inputRange: readonly number[],
    outputRange: readonly string[],
  ): string;
  export function useReducedMotion(): boolean;
  export const Easing: {
    inOut: (easing: unknown) => unknown;
    out: (easing: unknown) => unknown;
    cubic: unknown;
    sin: unknown;
  };
  const Animated: {
    View: React.FC<ViewProps>;
  };
  export default Animated;
}

declare module 'react-native-svg' {
  import type * as React from 'react';
  import type { StyleProp, ViewStyle } from 'react-native';

  export const Svg: React.FC<{
    width?: number | string;
    height?: number | string;
    viewBox?: string;
    style?: StyleProp<ViewStyle>;
    children?: React.ReactNode;
  }>;
  export const Defs: React.FC<{ children?: React.ReactNode }>;
  export const RadialGradient: React.FC<{
    id: string;
    cx?: string;
    cy?: string;
    r?: string;
    children?: React.ReactNode;
  }>;
  export const LinearGradient: React.FC<{
    id: string;
    x1?: string;
    y1?: string;
    x2?: string;
    y2?: string;
    children?: React.ReactNode;
  }>;
  export const Stop: React.FC<{
    offset: string;
    stopColor: string;
    stopOpacity?: number;
  }>;
  export const Circle: React.FC<{
    cx: number | string;
    cy: number | string;
    r: number | string;
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    strokeOpacity?: number;
    strokeDasharray?: string;
  }>;
  export const Path: React.FC<{
    d: string;
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    strokeLinecap?: 'butt' | 'round' | 'square';
    strokeOpacity?: number;
  }>;
  export const Line: React.FC<{
    x1: number | string;
    y1: number | string;
    x2: number | string;
    y2: number | string;
    stroke?: string;
    strokeWidth?: number;
    strokeOpacity?: number;
  }>;
  export default Svg;
}

declare module '@expo/vector-icons' {
  import type * as React from 'react';
  import type { TextStyle } from 'react-native';

  export const Ionicons: React.FC<{
    name: string;
    size?: number;
    color?: string;
    style?: TextStyle;
  }>;
}

declare module '@expo-google-fonts/roboto' {
  export function useFonts(fonts: Record<string, unknown>): [boolean, Error | null];
  export const Roboto_400Regular: number;
  export const Roboto_500Medium: number;
  export const Roboto_700Bold: number;
}
