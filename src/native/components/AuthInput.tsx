import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { CountryDialCode, SUPPORTED_COUNTRY_CODES } from '../../data/countryCodes';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_TYPOGRAPHY } from '../theme/typography';

export interface SelectOptionItem {
  id: string;
  label: string;
  subtitle?: string;
}

interface AuthInputProps extends Omit<TextInputProps, 'style'> {
  label: string;
  leftIconName: string;
  error?: string;
  entranceDelayMs?: number;
  isPassword?: boolean;
  isPhone?: boolean;
  selectedCountry?: CountryDialCode;
  onSelectCountry?: (country: CountryDialCode) => void;
  selectOptions?: readonly SelectOptionItem[];
  onSelectOption?: (option: SelectOptionItem) => void;
  selectModalTitle?: string;
  searchable?: boolean;
  inputRef?: React.Ref<TextInput>;
}

/**
 * Champ de formulaire SUNGA :
 * - Fond blanc #FFFFFF lisible, bordure #D9D9D9 (focus #FF7900)
 * - Texte noir #000000 (>= 16sp), placeholder #737373
 * - Zones tactiles >= 48dp
 */
export const AuthInput: React.FC<AuthInputProps> = ({
  label,
  leftIconName,
  error,
  entranceDelayMs = 160,
  isPassword = false,
  isPhone = false,
  selectedCountry,
  onSelectCountry,
  selectOptions,
  onSelectOption,
  selectModalTitle = 'Sélectionner',
  searchable = false,
  inputRef,
  onFocus,
  onBlur,
  value,
  placeholder,
  ...rest
}) => {
  const reduceMotion = useReducedMotion();
  const [isFocused, setIsFocused] = useState(false);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isCountryModalVisible, setIsCountryModalVisible] = useState(false);
  const [isOptionModalVisible, setIsOptionModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const entranceOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const entranceTranslateY = useSharedValue(reduceMotion ? 0 : 10);
  const focusProgress = useSharedValue(0);

  const isSelectMode = Boolean(selectOptions && selectOptions.length > 0);
  const activeHighlight = isFocused || isOptionModalVisible;

  useEffect(() => {
    if (reduceMotion) {
      entranceOpacity.value = 1;
      entranceTranslateY.value = 0;
      return;
    }

    entranceOpacity.value = withDelay(
      entranceDelayMs,
      withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) }),
    );
    entranceTranslateY.value = withDelay(
      entranceDelayMs,
      withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) }),
    );
  }, [entranceDelayMs, entranceOpacity, entranceTranslateY, reduceMotion]);

  useEffect(() => {
    focusProgress.value = withTiming(activeHighlight ? 1 : 0, {
      duration: reduceMotion ? 0 : 160,
      easing: Easing.out(Easing.cubic),
    });
  }, [activeHighlight, focusProgress, reduceMotion]);

  const containerEntranceStyle = useAnimatedStyle(() => ({
    opacity: entranceOpacity.value,
    transform: [{ translateY: entranceTranslateY.value }],
  }));

  const inputWrapperStyle = useAnimatedStyle(() => {
    const borderColor = error
      ? SUNGA_SURFACES.errorBorder
      : interpolateColor(
          focusProgress.value,
          [0, 1],
          [SUNGA_SURFACES.inputBorderDefault, SUNGA_SURFACES.inputBorderFocused],
        );

    const backgroundColor = error
      ? SUNGA_SURFACES.errorBg
      : interpolateColor(
          focusProgress.value,
          [0, 1],
          [SUNGA_SURFACES.inputBackground, SUNGA_SURFACES.inputFocusBackground],
        );

    return {
      borderColor,
      backgroundColor,
    };
  });

  const filteredOptions = selectOptions
    ? selectOptions.filter((opt) =>
        opt.label.toLowerCase().includes(searchQuery.trim().toLowerCase()),
      )
    : [];

  return (
    <Animated.View style={[styles.fieldBlock, containerEntranceStyle]}>
      <Text style={[SUNGA_TYPOGRAPHY.label, styles.label]}>{label}</Text>

      <Animated.View style={[styles.inputShell, inputWrapperStyle]}>
        <View style={styles.leftIconWrap} importantForAccessibility="no">
          <Ionicons
            name={leftIconName}
            size={20}
            color={activeHighlight ? SUNGA_COLORS.orangePrimary : SUNGA_SURFACES.textSecondary}
          />
        </View>

        {isPhone && selectedCountry ? (
          <Pressable
            onPress={() => setIsCountryModalVisible(true)}
            style={styles.countryTrigger}
            accessibilityRole="button"
            accessibilityLabel={`Indicatif international ${selectedCountry.dialCode}, ${selectedCountry.name}`}
            accessibilityHint="Appuyez pour changer l'indicatif du pays"
            hitSlop={6}
          >
            <Text style={SUNGA_TYPOGRAPHY.countryDial}>{selectedCountry.dialCode}</Text>
            <Ionicons name="chevron-down" size={16} color={SUNGA_COLORS.black} />
            <View style={styles.countryDivider} />
          </Pressable>
        ) : null}

        {isSelectMode ? (
          <Pressable
            onPress={() => {
              setSearchQuery('');
              setIsOptionModalVisible(true);
            }}
            style={styles.selectTrigger}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityHint={`Appuyez pour choisir ${label.toLowerCase()}`}
          >
            <Text
              numberOfLines={1}
              style={[
                SUNGA_TYPOGRAPHY.input,
                !value && { color: SUNGA_SURFACES.placeholder },
              ]}
            >
              {value || placeholder}
            </Text>
            <Ionicons name="chevron-down" size={20} color={SUNGA_COLORS.black} />
          </Pressable>
        ) : (
          <TextInput
            ref={inputRef}
            style={[SUNGA_TYPOGRAPHY.input, styles.textInput]}
            value={value}
            placeholder={placeholder}
            placeholderTextColor={SUNGA_SURFACES.placeholder}
            selectionColor={SUNGA_COLORS.orangePrimary}
            secureTextEntry={isPassword ? !isPasswordVisible : false}
            onFocus={() => {
              setIsFocused(true);
              onFocus?.();
            }}
            onBlur={() => {
              setIsFocused(false);
              onBlur?.();
            }}
            accessibilityLabel={label}
            {...rest}
          />
        )}

        {isPassword ? (
          <Pressable
            onPress={() => setIsPasswordVisible((prev) => !prev)}
            style={styles.eyeButton}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={
              isPasswordVisible
                ? 'Masquer le mot de passe'
                : 'Afficher le mot de passe'
            }
          >
            <Ionicons
              name={isPasswordVisible ? 'eye-off-outline' : 'eye-outline'}
              size={22}
              color={
                isPasswordVisible ? SUNGA_COLORS.orangePrimary : SUNGA_SURFACES.textSecondary
              }
            />
          </Pressable>
        ) : null}
      </Animated.View>

      {error ? (
        <View style={styles.errorRow} accessibilityLiveRegion="polite" accessibilityRole="alert">
          <Ionicons name="alert-circle-outline" size={16} color={SUNGA_SURFACES.errorText} />
          <Text style={[SUNGA_TYPOGRAPHY.errorText, styles.errorText]}>{error}</Text>
        </View>
      ) : null}

      {/* Sélecteur extensible d'indicatif international */}
      {isPhone && selectedCountry ? (
        <Modal
          visible={isCountryModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setIsCountryModalVisible(false)}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setIsCountryModalVisible(false)}
          >
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={[SUNGA_TYPOGRAPHY.cardTitle, styles.modalTitle]}>
                  Choisir un indicatif
                </Text>
                <Pressable
                  onPress={() => setIsCountryModalVisible(false)}
                  style={styles.modalCloseBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Fermer le sélecteur d'indicatif"
                >
                  <Ionicons name="close" size={24} color={SUNGA_COLORS.black} />
                </Pressable>
              </View>

              <FlatList
                data={SUPPORTED_COUNTRY_CODES}
                keyExtractor={(item) => item.iso}
                ItemSeparatorComponent={() => <View style={styles.modalSeparator} />}
                renderItem={({ item }) => {
                  const isSelected = item.iso === selectedCountry.iso;
                  return (
                    <Pressable
                      onPress={() => {
                        onSelectCountry?.(item);
                        setIsCountryModalVisible(false);
                      }}
                      style={[styles.countryRow, isSelected && styles.countryRowSelected]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                    >
                      <Text style={SUNGA_TYPOGRAPHY.input}>{item.name}</Text>
                      <Text
                        style={[
                          SUNGA_TYPOGRAPHY.countryDial,
                          isSelected && { color: SUNGA_COLORS.orangePrimary },
                        ]}
                      >
                        {item.dialCode}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>
          </Pressable>
        </Modal>
      ) : null}

      {/* Sélecteur d'options (ex. Communes de Kinshasa) */}
      {isSelectMode ? (
        <Modal
          visible={isOptionModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setIsOptionModalVisible(false)}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setIsOptionModalVisible(false)}
          >
            <View style={[styles.modalCard, styles.selectModalCard]}>
              <View style={styles.modalHeader}>
                <Text style={[SUNGA_TYPOGRAPHY.cardTitle, styles.modalTitle]}>
                  {selectModalTitle}
                </Text>
                <Pressable
                  onPress={() => setIsOptionModalVisible(false)}
                  style={styles.modalCloseBtn}
                  accessibilityRole="button"
                  accessibilityLabel={`Fermer ${selectModalTitle}`}
                >
                  <Ionicons name="close" size={24} color={SUNGA_COLORS.black} />
                </Pressable>
              </View>

              {searchable ? (
                <View style={styles.searchBar}>
                  <Ionicons name="search-outline" size={18} color={SUNGA_SURFACES.textSecondary} />
                  <TextInput
                    style={[SUNGA_TYPOGRAPHY.input, styles.searchInput]}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Rechercher une commune..."
                    placeholderTextColor={SUNGA_SURFACES.placeholder}
                    selectionColor={SUNGA_COLORS.orangePrimary}
                    autoCorrect={false}
                  />
                </View>
              ) : null}

              <FlatList
                data={filteredOptions}
                keyExtractor={(item) => item.id}
                ItemSeparatorComponent={() => <View style={styles.modalSeparator} />}
                renderItem={({ item }) => {
                  const isSelected = item.label === value;
                  return (
                    <Pressable
                      onPress={() => {
                        onSelectOption?.(item);
                        setIsOptionModalVisible(false);
                      }}
                      style={[styles.countryRow, isSelected && styles.countryRowSelected]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                    >
                      <View>
                        <Text
                          style={[
                            SUNGA_TYPOGRAPHY.input,
                            isSelected && { color: SUNGA_COLORS.orangePrimary, fontWeight: '700' },
                          ]}
                        >
                          {item.label}
                        </Text>
                        {item.subtitle ? (
                          <Text style={styles.optionSubtitle}>{item.subtitle}</Text>
                        ) : null}
                      </View>
                      {isSelected ? (
                        <Ionicons
                          name="checkmark-circle"
                          size={20}
                          color={SUNGA_COLORS.orangePrimary}
                        />
                      ) : null}
                    </Pressable>
                  );
                }}
              />
            </View>
          </Pressable>
        </Modal>
      ) : null}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  fieldBlock: {
    marginBottom: 18,
  },
  label: {
    marginBottom: 8,
    marginLeft: 2,
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    borderRadius: 16,
    borderWidth: 1.5,
    paddingHorizontal: 14,
  },
  leftIconWrap: {
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countryTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    gap: 5,
    paddingRight: 10,
    marginRight: 10,
  },
  countryDivider: {
    width: 1.5,
    height: 22,
    backgroundColor: SUNGA_COLORS.divider,
    marginLeft: 6,
  },
  textInput: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 10,
  },
  selectTrigger: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  eyeButton: {
    minWidth: 46,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -8,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 7,
    marginLeft: 2,
  },
  errorText: {
    flex: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: SUNGA_SURFACES.modalBackdrop,
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: SUNGA_COLORS.cardBg,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    padding: 18,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
  selectModalCard: {
    maxHeight: '76%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
  },
  modalCloseBtn: {
    minWidth: 46,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.lightGray,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 48,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 6,
  },
  modalSeparator: {
    height: 1,
    backgroundColor: SUNGA_COLORS.divider,
  },
  countryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 50,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  countryRowSelected: {
    backgroundColor: SUNGA_SURFACES.cardSelectedBackground,
  },
  optionSubtitle: {
    fontSize: 14,
    color: SUNGA_SURFACES.textMuted,
    marginTop: 2,
  },
});
