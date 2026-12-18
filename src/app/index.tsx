import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const colors = {
  background: '#0B0B0F',
  surface: '#17171D',
  surfaceRaised: '#202027',
  pink: '#FF3D8D',
  pinkTint: '#321624',
  text: '#F5F5F7',
  muted: '#A1A1AA',
  border: '#2B2B34',
} as const;

const navigationItems = ['Koti', 'Treenit', 'Tulokset', 'Profiili'];

export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <View style={styles.brand}>
              <View style={styles.brandMark}>
                <Text style={styles.brandMarkText}>F</Text>
              </View>
              <Text style={styles.brandName}>FORMA</Text>
            </View>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>A</Text>
            </View>
          </View>

          <View style={styles.greeting}>
            <Text style={styles.eyebrow}>TREENIPÄIVÄ</Text>
            <Text style={styles.greetingTitle}>Hyvää treenipäivää</Text>
            <Text style={styles.greetingSubtitle}>Valmiina tekemään tänään?</Text>
          </View>

          <View style={styles.featureCard}>
            <View style={styles.featureGlow} />
            <View style={styles.featureTag}>
              <View style={styles.liveDot} />
              <Text style={styles.featureTagText}>PÄIVÄN TREENI</Text>
            </View>
            <Text style={styles.featureTitle}>Rinta &amp; ojentajat</Text>
            <Text style={styles.featureDescription}>Voimaa yläkroppaan</Text>
            <View style={styles.featureMeta}>
              <Text style={styles.featureMetaText}>6 liikettä</Text>
              <View style={styles.metaSeparator} />
              <Text style={styles.featureMetaText}>Noin 50 min</Text>
            </View>
            <View style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Aloita treeni</Text>
              <Text style={styles.primaryButtonArrow}>→</Text>
            </View>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>03</Text>
              <Text style={styles.statLabel}>TREENIÄ TÄLLÄ VIIKOLLA</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>2 h 40 min</Text>
              <Text style={styles.statLabel}>AIKAA SALILLA</Text>
            </View>
          </View>

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Viimeisin treeni</Text>
            <Text style={styles.sampleLabel}>ESIMERKKI</Text>
          </View>

          <View style={styles.workoutCard}>
            <View style={styles.workoutIcon}>
              <Text style={styles.workoutIconText}>R</Text>
            </View>
            <View style={styles.workoutDetails}>
              <Text style={styles.workoutTitle}>Rinta &amp; ojentajat</Text>
              <Text style={styles.workoutSubtitle}>Eilen · 5 liikettä · 18 sarjaa</Text>
            </View>
            <Text style={styles.workoutArrow}>›</Text>
          </View>

          <View style={styles.secondaryButton}>
            <View style={styles.plusIcon}>
              <Text style={styles.plusIconText}>+</Text>
            </View>
            <Text style={styles.secondaryButtonText}>Luo uusi treenipohja</Text>
          </View>
        </ScrollView>

        <View style={styles.bottomNavigation}>
          {navigationItems.map((item, index) => (
            <View key={item} style={styles.navigationItem}>
              <View style={[styles.navigationIndicator, index === 0 && styles.navigationIndicatorActive]} />
              <Text style={[styles.navigationLabel, index === 0 && styles.navigationLabelActive]}>
                {item}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  screen: {
    flex: 1,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 560,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 22,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandMark: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.pink,
  },
  brandMarkText: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  brandName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 2.2,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  greeting: {
    gap: 5,
    marginTop: 4,
  },
  eyebrow: {
    color: colors.pink,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  greetingTitle: {
    color: colors.text,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  greetingSubtitle: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 21,
  },
  featureCard: {
    overflow: 'hidden',
    borderRadius: 26,
    padding: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  featureGlow: {
    position: 'absolute',
    top: -75,
    right: -55,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: colors.pinkTint,
  },
  featureTag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: colors.pinkTint,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.pink,
  },
  featureTagText: {
    color: colors.pink,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  featureTitle: {
    marginTop: 7,
    color: colors.text,
    fontSize: 25,
    lineHeight: 31,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  featureDescription: {
    color: colors.muted,
    fontSize: 14,
  },
  featureMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 3,
  },
  featureMetaText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
  },
  metaSeparator: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.muted,
  },
  primaryButton: {
    marginTop: 10,
    minHeight: 52,
    borderRadius: 16,
    paddingHorizontal: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.pink,
  },
  primaryButtonText: {
    color: '#1A0B11',
    fontSize: 15,
    fontWeight: '800',
  },
  primaryButtonArrow: {
    color: '#1A0B11',
    fontSize: 23,
    lineHeight: 25,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statCard: {
    flex: 1,
    minHeight: 100,
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statValue: {
    color: colors.text,
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  statLabel: {
    color: colors.muted,
    fontSize: 9,
    lineHeight: 13,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: -10,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  sampleLabel: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  workoutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 15,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  workoutIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.pinkTint,
  },
  workoutIconText: {
    color: colors.pink,
    fontSize: 17,
    fontWeight: '800',
  },
  workoutDetails: {
    flex: 1,
    gap: 4,
  },
  workoutTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  workoutSubtitle: {
    color: colors.muted,
    fontSize: 11,
  },
  workoutArrow: {
    color: colors.muted,
    fontSize: 26,
    lineHeight: 28,
  },
  secondaryButton: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: '#71304C',
    backgroundColor: '#171117',
  },
  plusIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.pinkTint,
  },
  plusIconText: {
    color: colors.pink,
    fontSize: 17,
    lineHeight: 20,
    fontWeight: '700',
  },
  secondaryButtonText: {
    color: colors.pink,
    fontSize: 14,
    fontWeight: '700',
  },
  bottomNavigation: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  navigationItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minWidth: 58,
  },
  navigationIndicator: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'transparent',
  },
  navigationIndicatorActive: {
    backgroundColor: colors.pink,
  },
  navigationLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '600',
  },
  navigationLabelActive: {
    color: colors.pink,
    fontWeight: '700',
  },
});
