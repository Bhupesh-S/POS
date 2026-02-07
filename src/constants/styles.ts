import { StyleSheet } from 'react-native';
import { COLORS, SPACING, SIZES, SHADOWS } from './theme';

export const commonStyles = StyleSheet.create({
  // Container styles
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  contentContainer: {
    padding: SPACING.lg,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radiusLg,
    padding: SPACING.lg,
    ...SHADOWS.md,
  },

  // Text styles
  heading1: {
    fontSize: SIZES.font3xl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  heading2: {
    fontSize: SIZES.font2xl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  heading3: {
    fontSize: SIZES.fontXl,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  bodyText: {
    fontSize: SIZES.fontBase,
    color: COLORS.textPrimary,
  },
  bodyTextSecondary: {
    fontSize: SIZES.fontBase,
    color: COLORS.textSecondary,
  },
  caption: {
    fontSize: SIZES.fontSm,
    color: COLORS.textSecondary,
  },

  // Button styles
  button: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    borderRadius: SIZES.radiusMd,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  buttonPrimary: {
    backgroundColor: COLORS.primary,
  },
  buttonOutline: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: 'transparent',
  },
  buttonText: {
    fontSize: SIZES.fontBase,
    fontWeight: '600',
  },
  buttonTextPrimary: {
    color: COLORS.textOnPrimary,
  },
  buttonTextOutline: {
    color: COLORS.textPrimary,
  },

  // Input styles
  input: {
    backgroundColor: COLORS.inputBackground,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.radiusMd,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    fontSize: SIZES.fontBase,
    color: COLORS.textPrimary,
  },
  inputLabel: {
    fontSize: SIZES.fontSm,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: SPACING.sm,
  },

  // Badge styles
  badge: {
    paddingVertical: 4,
    paddingHorizontal: SPACING.md,
    borderRadius: SIZES.radiusFull,
    alignSelf: 'flex-start',
  },
  badgeSuccess: {
    backgroundColor: COLORS.successLight,
  },
  badgeWarning: {
    backgroundColor: COLORS.warningLight,
  },
  badgeError: {
    backgroundColor: COLORS.errorLight,
  },
  badgeText: {
    fontSize: SIZES.fontXs,
    fontWeight: '600',
  },
  badgeTextSuccess: {
    color: COLORS.success,
  },
  badgeTextWarning: {
    color: COLORS.warning,
  },
  badgeTextError: {
    color: COLORS.error,
  },

  // Layout utilities
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  spaceBetween: {
    justifyContent: 'space-between',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  shadow: SHADOWS.md,
});
