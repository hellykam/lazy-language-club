import { useEffect, useState } from 'react'
import {
  Box,
  Typography,
  Button,
  Grid,
  Card,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Stack,
} from '@mui/material'
import api from '../lib/api'
import faqsData from '../data/faqs.json'
import galleryData from '../data/gallery.json'
import languageFlagsData from '../data/languageFlags.json'

// Colors from Framer design
const colors = {
  textPrimary: '#333333',
  textSecondary: '#666666',
  accentBlue: '#5383EC',
  bgLight: '#fafafa',
  badgeBlueBg: '#E5F0FF',
  badgeBlueText: '#0066FF',
  badgeGreenBg: '#E9FBF0',
  badgeGreenText: '#22CC66',
  badgePurpleBg: '#EDE5FF',
  badgePurpleText: '#8855FF',
  badgeCyanBg: '#E5F5FF',
  badgeCyanText: '#0099FF',
}

// Flag emoji helper
function getFlagEmoji(flagCode) {
  if (!flagCode) return ''
  const codePoints = flagCode
    .toUpperCase()
    .split('')
    .map(char => 127397 + char.charCodeAt())
  return String.fromCodePoint(...codePoints)
}

// Feature Badge
function FeatureBadge({ label, color = 'blue' }) {
  const bgColor = {
    blue: colors.badgeBlueBg,
    green: colors.badgeGreenBg,
    purple: colors.badgePurpleBg,
  }[color]

  const textColor = {
    blue: colors.badgeBlueText,
    green: colors.badgeGreenText,
    purple: colors.badgePurpleText,
  }[color]

  return (
    <Box
      sx={{
        bgcolor: bgColor,
        color: textColor,
        fontWeight: 600,
        fontSize: { xs: '0.75rem', sm: '0.875rem', md: '1rem' },
        px: { xs: 1.5, sm: 2, md: 2.5 },
        py: { xs: 0.6, sm: 0.75, md: 1 },
        borderRadius: 1.5,
        display: 'inline-block',
      }}
    >
      {label}
    </Box>
  )
}

// Language flag component
function LanguageFlag({ flagCode, name }) {
  return (
    <Box
      sx={{
        width: { xs: 32, sm: 40, md: 48 },
        height: { xs: 32, sm: 40, md: 48 },
        borderRadius: 2,
        overflow: 'hidden',
        bgcolor: '#f5f5f5',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: { xs: '1.25rem', sm: '1.4rem', md: '1.6rem' },
      }}
      title={name}
    >
      {getFlagEmoji(flagCode || 'un')}
    </Box>
  )
}

export default function Home() {
  const [languages, setLanguages] = useState([])

  useEffect(() => {
    api.listLanguages().then(data => {
      // Handle both array and paginated response
      setLanguages(Array.isArray(data) ? data : data?.results || [])
    }).catch(err => {
      console.error('Failed to load languages:', err)
    })
  }, [])

  return (
    <Box sx={{ bgcolor: '#fff', minHeight: '100vh' }}>
      {/* Hero Section */}
      <Box
        sx={{
          py: { xs: 4, sm: 6, md: 10 },
          bgcolor: '#fff',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <Box sx={{ maxWidth: 1440, width: '100%', px: { xs: 2, md: 6 } }}>
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', md: 'row' },
              gap: { xs: 4, md: 6 },
              alignItems: 'center',
            }}
          >
            {/* Left Content */}
            <Box sx={{ flex: 1 }}>
              <Stack spacing={{ xs: 2, sm: 2.5, md: 3 }}>
                {/* Title */}
                <Typography
                  variant="h1"
                  sx={{
                    fontSize: { xs: '2rem', sm: '2.5rem', md: '3.5rem', lg: '4.375rem' },
                    fontWeight: 700,
                    letterSpacing: '-0.0625rem',
                    lineHeight: 1.1,
                    color: colors.textPrimary,
                  }}
                >
                  Lazy<br />Language Club
                </Typography>

                {/* Description */}
                <Typography
                  sx={{
                    fontSize: { xs: '0.95rem', sm: '1rem', md: '1.0625rem' },
                    color: colors.textSecondary,
                    maxWidth: 480,
                    lineHeight: 1.6,
                  }}
                >
                  We wanna be <strong>polyglots in 5 years</strong> and speak{' '}
                  <strong>12 languages</strong> with minimum study. Here we are
                  experimenting with studying them all at the same time.
                </Typography>

                {/* Subtitle */}
                <Typography
                  sx={{
                    fontFamily: '"Cormorant Garamond", serif',
                    fontStyle: 'italic',
                    fontWeight: 600,
                    fontSize: { xs: '1.25rem', sm: '1.4rem', md: '1.6rem' },
                    color: colors.textPrimary,
                    lineHeight: 1.3,
                  }}
                >
                  For Digital Nomads &<br />Lazy Language Learners
                </Typography>

                {/* Badges */}
                <Stack direction="row" spacing={1.5} useFlexGap flexWrap="wrap">
                  <FeatureBadge label="Online, 40 min" color="blue" />
                  <FeatureBadge label="No homework" color="green" />
                  <FeatureBadge label="Newbie-friendly" color="purple" />
                </Stack>

                {/* CTA Button */}
                <Button
                  component="a"
                  href="https://forms.gle/SFds4Duyxwe5xxY36"
                  target="_blank"
                  rel="noopener"
                  variant="contained"
                  sx={{
                    py: 1,
                    px: 2.5,
                    bgcolor: '#333',
                    color: '#fff',
                    fontSize: { xs: '0.95rem', sm: '1rem', md: '1.0625rem' },
                    fontWeight: 600,
                    borderRadius: 1.5,
                    width: { xs: '100%', sm: 'auto' },
                    maxWidth: { xs: 280, sm: 'none' },
                    minWidth: { sm: 180 },
                    textTransform: 'none',
                    '&:hover': {
                      bgcolor: '#555',
                    },
                  }}
                >
                  Apply to next group
                </Button>
              </Stack>
            </Box>

            {/* Right Image */}
            <Box
              sx={{
                flex: { md: '0 0 400px' },
                display: { xs: 'none', md: 'block' },
              }}
            >
              <Box
                component="img"
                src="https://framerusercontent.com/images/QAOeaklgpi3QffIKzqBV3M1Rm7Q.png"
                alt="Language learning illustration"
                loading="lazy"
                sx={{
                  width: '100%',
                  maxWidth: 400,
                  height: 'auto',
                  display: 'block',
                }}
              />
            </Box>
          </Box>
        </Box>
      </Box>

      {/* 6 Images Grid */}
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4, px: { xs: 2, md: 6 } }}>
        <Box sx={{ maxWidth: 1440, width: '100%' }}>
          <Grid container spacing={2} justifyContent="center">
            {galleryData.map((image) => (
              <Grid item xs={4} md={4} key={image.id} sx={{ display: 'flex', justifyContent: 'center' }}>
                <Box
                  component="img"
                  src={image.url}
                  alt={image.alt}
                  loading="lazy"
                  sx={{
                    width: '100%',
                    maxWidth: 300,
                    aspectRatio: '1',
                    borderRadius: 2,
                    objectFit: 'cover',
                  }}
                />
              </Grid>
            ))}
          </Grid>
        </Box>
      </Box>

      {/* Logic Section */}
      <Box sx={{ py: { xs: 8, md: 12 }, px: 2, bgcolor: colors.bgLight }}>
        <Box sx={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
          <Box sx={{ maxWidth: 1440, width: '100%', px: { xs: 2, md: 6 } }}>
          <Stack spacing={4} alignItems="center">
            <Typography
              variant="h2"
              sx={{
                fontSize: { xs: '2rem', md: '3.125rem' },
                fontWeight: 700,
                letterSpacing: '-0.0625rem',
                textAlign: 'center',
                color: colors.textPrimary,
              }}
            >
              Discover an Experimental Way to{' '}
              <Box component="span" sx={{ color: colors.accentBlue }}>
                Meet
              </Box>{' '}
              Languages
            </Typography>

            <Typography
              variant="body1"
              sx={{
                fontSize: { xs: '1rem', md: '1.125rem' },
                textAlign: 'center',
                color: colors.textSecondary,
                maxWidth: 700,
              }}
            >
              It is <strong>not</strong> a language course. We've revolutionized
              the way languages are learned by combining techniques like the{' '}
              <strong>shadowing</strong> and the &quot;<strong>
                reading sentences each day
              </strong>
              &quot; technique, resulting in a dynamic and effective approach.
            </Typography>

            {/* 14 langs Card */}
            <Card
              sx={{
                p: 3,
                width: '100%',
                bgcolor: '#fff',
                border: '1px solid #e0e0e0',
                borderRadius: 2,
              }}
            >
              <Typography
                variant="h5"
                sx={{
                  fontWeight: 500,
                  color: colors.textPrimary,
                  mb: 2,
                  fontSize: { xs: '1.25rem', md: '1.5rem' },
                }}
              >
                14 langs
              </Typography>
              <Typography
                variant="body2"
                sx={{ color: colors.textSecondary, mb: 3, fontSize: '0.875rem' }}
              >
                Korean, Georgian, Turkish, Tatar, German, Dutch, English, Romanian, French,
                Italian, Spanish, Ukrainian, Serbian, Russian, and Japanese
              </Typography>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: 'repeat(4, 1fr)', sm: 'repeat(8, 1fr)' },
                  gap: 1.5,
                }}
              >
                {languageFlagsData.map((lang) => (
                  <Box
                    key={lang.code}
                    component="img"
                    src={lang.img}
                    alt={`${lang.name} flag`}
                    loading="lazy"
                    sx={{
                      width: '100%',
                      aspectRatio: '1',
                      borderRadius: 1.5,
                      objectFit: 'cover',
                    }}
                  />
                ))}
              </Box>
            </Card>

            {/* Feature Cards */}
            <Grid container spacing={3} sx={{ mt: 2 }}>
              {/* Interactive Learning + YouTube Video - Two cards in one Grid item */}
              <Grid item xs={12} sm={6} md={4}>
                <Stack spacing={2} sx={{ height: '100%' }}>
                  {/* Interactive Learning Card */}
                  <Card
                    sx={{
                      p: 2.5,
                      bgcolor: colors.badgeBlueBg,
                      borderRadius: 2,
                    }}
                  >
                    <Typography
                      variant="h6"
                      sx={{
                        fontWeight: 600,
                        color: colors.badgeBlueText,
                        fontSize: { xs: '1rem', md: '1.125rem' },
                      }}
                    >
                      Interactive Learning is stress-free
                    </Typography>
                  </Card>

                  {/* YouTube Video Card */}
                  <Card
                    sx={{
                      p: 0,
                      borderRadius: 2,
                      overflow: 'hidden',
                      bgcolor: 'transparent',
                    }}
                  >
                    <Box
                      sx={{
                        position: 'relative',
                        width: '100%',
                        aspectRatio: '16/9',
                        bgcolor: '#000',
                      }}
                    >
                      <Box
                        component="iframe"
                        src="https://www.youtube.com/embed/Ao2Sxb1DOik?iv_load_policy=3&rel=0&modestbranding=1&playsinline=1"
                        title="Interactive Learning Demo Video"
                        allow="presentation; fullscreen; accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                        sx={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          height: '100%',
                          border: 'none',
                        }}
                      />
                    </Box>
                  </Card>
                </Stack>
              </Grid>

              {/* Listen Card */}
              <Grid item xs={12} md={4}>
                <Card
                  sx={{
                    p: 3,
                    height: '100%',
                    bgcolor: '#fff',
                    border: '1px solid #e0e0e0',
                    borderRadius: 2,
                  }}
                >
                  <Typography
                    variant="subtitle2"
                    sx={{ color: colors.textSecondary, mb: 1, fontSize: '0.875rem' }}
                  >
                    Recordings
                  </Typography>
                  <Typography
                    variant="h6"
                    sx={{ fontWeight: 500, color: colors.textPrimary }}
                  >
                    Listen
                  </Typography>
                </Card>
              </Grid>

              {/* Read Card */}
              <Grid item xs={12} sm={6} md={4}>
                <Card
                  sx={{
                    p: 3,
                    height: '100%',
                    bgcolor: '#fff',
                    border: '1px solid #e0e0e0',
                    borderRadius: 2,
                  }}
                >
                  <Typography
                    variant="subtitle2"
                    sx={{ color: colors.textSecondary, mb: 1, fontSize: '0.875rem' }}
                  >
                    Words and phrases
                  </Typography>
                  <Typography
                    variant="h6"
                    sx={{ fontWeight: 500, color: colors.textPrimary }}
                  >
                    Read
                  </Typography>
                  <Typography variant="body2" sx={{ color: colors.textSecondary, fontSize: '0.875rem' }}>
                    We picked words, grammar phrases that help to kickstart a new language
                  </Typography>
                </Card>
              </Grid>

              {/* Repeat Card */}
              <Grid item xs={12} sm={6} md={4}>
                <Card
                  sx={{
                    p: 3,
                    height: '100%',
                    bgcolor: '#fff',
                    border: '1px solid #e0e0e0',
                    borderRadius: 2,
                  }}
                >
                  <Typography
                    variant="h6"
                    sx={{ fontWeight: 500, color: colors.textPrimary }}
                  >
                    Repeat
                  </Typography>
                  <Typography
                    variant="subtitle2"
                    sx={{ color: colors.textSecondary, fontSize: '0.875rem' }}
                  >
                    5 words / month
                  </Typography>
                </Card>
              </Grid>

              {/* Results Card with YouTube Videos */}
              <Grid item xs={12} md={4}>
                <Card
                  sx={{
                    p: 3,
                    height: '100%',
                    bgcolor: '#fff',
                    border: '1px solid #e0e0e0',
                    borderRadius: 2,
                  }}
                >
                  <Typography
                    variant="h6"
                    sx={{ fontWeight: 500, color: colors.textPrimary, mb: 1 }}
                  >
                    Results
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ color: colors.textSecondary, fontSize: '0.875rem', mb: 2 }}
                  >
                    We've got some intriguing findings to share soon.
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{ color: colors.textSecondary, fontSize: '0.75rem', mb: 2, display: 'block' }}
                  >
                    Here is Nelli, reading in 10 langs after 6 months.
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
                    <Box
                      sx={{
                        position: 'relative',
                        flex: 1,
                        aspectRatio: '16/9',
                        borderRadius: 1,
                        overflow: 'hidden',
                        bgcolor: '#000',
                      }}
                    >
                      <Box
                        component="iframe"
                        src="https://www.youtube.com/embed/z4bc5Es2POo?iv_load_policy=3&rel=0&modestbranding=1&playsinline=1"
                        title="Nelli reading in 10 languages - Part 1"
                        allow="presentation; fullscreen; accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                        sx={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          height: '100%',
                          border: 'none',
                        }}
                      />
                    </Box>
                    <Box
                      sx={{
                        position: 'relative',
                        flex: 1,
                        aspectRatio: '16/9',
                        borderRadius: 1,
                        overflow: 'hidden',
                        bgcolor: '#000',
                      }}
                    >
                      <Box
                        component="iframe"
                        src="https://www.youtube.com/embed/bEG5OqIHBmQ?iv_load_policy=3&rel=0&modestbranding=1&playsinline=1"
                        title="Nelli reading in 10 languages - Part 2"
                        allow="presentation; fullscreen; accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                        sx={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          height: '100%',
                          border: 'none',
                        }}
                      />
                    </Box>
                  </Box>
                </Card>
              </Grid>

              {/* We teach each other Card */}
              <Grid item xs={12} sm={6} md={6}>
                <Card
                  sx={{
                    p: 3,
                    height: '100%',
                    bgcolor: colors.badgeCyanBg,
                    borderRadius: 2,
                  }}
                >
                  <Box
                    sx={{
                      bgcolor: 'rgba(0, 153, 255, 0.1)',
                      color: colors.badgeCyanText,
                      fontWeight: 600,
                      fontSize: '0.875rem',
                      px: 1.5,
                      py: 0.75,
                      borderRadius: 1,
                      display: 'inline-block',
                      mb: 2,
                    }}
                  >
                    Community Collaboration
                  </Box>
                  <Typography
                    variant="h6"
                    sx={{
                      fontWeight: 600,
                      color: colors.textPrimary,
                      mb: 1,
                    }}
                  >
                    We teach each other
                  </Typography>
                  <Typography variant="body2" sx={{ color: colors.textSecondary, fontSize: '0.875rem' }}>
                    Love comparing languages and dissecting their structures. Tune in, identify, and appreciate accents — it's like music to our language-loving ears.
                  </Typography>
                </Card>
              </Grid>

              {/* Method Card with multiple badges */}
              <Grid item xs={12} sm={6} md={6}>
                <Card
                  sx={{
                    p: 3,
                    height: '100%',
                    bgcolor: '#fff',
                    border: '1px solid #e0e0e0',
                    borderRadius: 2,
                  }}
                >
                  <Typography
                    variant="h6"
                    sx={{ fontWeight: 600, color: colors.textPrimary, mb: 1 }}
                  >
                    Method
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ color: colors.textSecondary, fontSize: '0.875rem', mb: 2 }}
                  >
                    Our method is based on{' '}
                    <Box
                      component="a"
                      href="https://youtu.be/ljEP_ywBm7I?si=_9bfTT8tvIHHGleG"
                      target="_blank"
                      rel="noopener"
                      sx={{ color: colors.accentBlue, textDecoration: 'underline' }}
                    >
                      Shadowing
                    </Box>
                    , &quot;continuous reading technique&quot;, 1 year research of polyglot's brain, language learning researches.
                  </Typography>
                  <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                    <Box
                      sx={{
                        bgcolor: colors.badgeBlueBg,
                        color: colors.badgeBlueText,
                        fontWeight: 600,
                        fontSize: '0.875rem',
                        px: 1.5,
                        py: 0.75,
                        borderRadius: 1,
                      }}
                    >
                      seeking pre-school/kindergarten format
                    </Box>
                    <Box
                      sx={{
                        bgcolor: colors.badgeBlueBg,
                        color: colors.badgeBlueText,
                        fontWeight: 600,
                        fontSize: '0.875rem',
                        px: 1.5,
                        py: 0.75,
                        borderRadius: 1,
                      }}
                    >
                      unhurried, laid-back pace
                    </Box>
                    <Box
                      sx={{
                        bgcolor: colors.badgeCyanBg,
                        color: colors.badgeCyanText,
                        fontWeight: 600,
                        fontSize: '0.875rem',
                        px: 1.5,
                        py: 0.75,
                        borderRadius: 1,
                      }}
                    >
                      small step at a time
                    </Box>
                  </Stack>
                  <Box sx={{ mt: 2 }}>
                    <Button
                      component="a"
                      href="./method"
                      sx={{
                        bgcolor: '#333',
                        color: '#fff',
                        fontSize: '0.875rem',
                        fontWeight: 600,
                        borderRadius: 1.5,
                        px: 2,
                        py: 0.75,
                        textTransform: 'none',
                        '&:hover': { bgcolor: '#555' },
                      }}
                    >
                      Read More
                    </Button>
                  </Box>
                </Card>
              </Grid>

              {/* You want to Card */}
              <Grid item xs={12} md={4}>
                <Card
                  sx={{
                    p: 3,
                    height: '100%',
                    bgcolor: '#fff',
                    border: '1px solid #e0e0e0',
                    borderRadius: 2,
                  }}
                >
                  <Typography
                    variant="h6"
                    sx={{ fontWeight: 600, color: colors.textPrimary, mb: 2 }}
                  >
                    <strong>You want to:</strong>
                  </Typography>
                  <Stack spacing={1}>
                    {[
                      'Learn many languages, but we know it takes time',
                      'Learn slowly, in a relaxed and structured way',
                      'Dabble in (try, play with, have a slow-start in) new languages',
                      'Revisit old ones, have a place where we can use them',
                      'Learn the basics now in advantage for future focused study',
                      'Overcome fears of trying, making mistakes',
                      'Teach each other langs we speak, because it improves personal knowledge',
                      'Learn how to switch without brain fog',
                    ].map((item, index) => (
                      <Typography
                        key={index}
                        variant="body2"
                        sx={{ color: colors.textSecondary, fontSize: '0.875rem' }}
                      >
                        {item}
                      </Typography>
                    ))}
                  </Stack>
                </Card>
              </Grid>

              {/* You believe that Card */}
              <Grid item xs={12} md={4}>
                <Card
                  sx={{
                    p: 3,
                    height: '100%',
                    bgcolor: '#fff',
                    border: '1px solid #e0e0e0',
                    borderRadius: 2,
                  }}
                >
                  <Typography
                    variant="h6"
                    sx={{ fontWeight: 600, color: colors.textPrimary, mb: 1 }}
                  >
                    <strong>You believe that</strong>
                  </Typography>
                  <Typography
                    variant="subtitle2"
                    sx={{ color: colors.textSecondary, fontSize: '0.875rem', mb: 2 }}
                  >
                    and why do we do that
                  </Typography>
                  <Stack spacing={1.5}>
                    <Typography variant="body2" sx={{ color: colors.textSecondary, fontSize: '0.875rem' }}>
                      Language is a journey, not a race
                    </Typography>
                    <Typography variant="body2" sx={{ color: colors.textSecondary, fontSize: '0.875rem' }}>
                      Consistency outweighs intensity: the brain becomes familiar with a new lang through regular engagement
                    </Typography>
                    <Typography variant="body2" sx={{ color: colors.textSecondary, fontSize: '0.875rem' }}>
                      Immersion is more effective than memorizing 100 new words
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ color: 'rgb(57, 0, 171)', fontSize: '0.875rem', fontWeight: 600 }}
                    >
                      <strong>It's possible to learn 10+ languages, we all had 10+ subjects in school, and we made it through</strong>
                    </Typography>
                  </Stack>
                </Card>
              </Grid>

              {/* About the club Card */}
              <Grid item xs={12} md={4}>
                <Card
                  sx={{
                    p: 3,
                    height: '100%',
                    bgcolor: '#fff',
                    border: '1px solid #e0e0e0',
                    borderRadius: 2,
                  }}
                >
                  <Typography
                    variant="h6"
                    sx={{ fontWeight: 600, color: colors.textPrimary, mb: 2 }}
                  >
                    <strong>About the club:</strong>
                  </Typography>
                  <Stack spacing={1}>
                    {[
                      'It is donation-based this year',
                      '10+ languages at once, but slow',
                      'Your language talent doesn\'t matter, we are very slow ourselves',
                      'There are no teachers, no ads, just me as the organizer. I invite guest-hosts & tutors',
                      'It\'s not traditional lessons or courses',
                      'There are 5-10 regular members',
                      'There\'s also a lively chat with memes and discussions',
                      'We meet in Zoom for 40-minute sessions, using methods we\'ve refined over the past year that have shown the best results',
                    ].map((item, index) => (
                      <Typography
                        key={index}
                        variant="body2"
                        sx={{ color: colors.textSecondary, fontSize: '0.875rem' }}
                      >
                        {item}
                      </Typography>
                    ))}
                  </Stack>
                </Card>
              </Grid>
            </Grid>

            {/* Language = journey + consistency + immersion Section */}
            <Box sx={{ width: '100%', mt: 4 }}>
              <Typography
                variant="h3"
                sx={{
                  fontSize: { xs: '1.75rem', md: '3.125rem' },
                  fontWeight: 700,
                  letterSpacing: '-0.0625rem',
                  color: colors.textPrimary,
                }}
              >
                Language = <br />
                journey + consistency + immersion
              </Typography>
            </Box>
          </Stack>
          </Box>
        </Box>
      </Box>

      {/* Join Here Section */}
      <Box sx={{ py: { xs: 6, md: 8 }, px: 2, bgcolor: '#fff' }}>
        <Box sx={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
          <Box sx={{ maxWidth: 960, width: '100%', px: { xs: 2, md: 4 } }}>
          <Typography
            variant="h2"
            sx={{
              fontSize: { xs: '2rem', md: '3rem' },
              fontWeight: 700,
              mb: 2,
              color: colors.textPrimary,
            }}
          >
            Join here
          </Typography>
          <Typography
            variant="body1"
            sx={{
              color: colors.textSecondary,
              mb: 4,
              fontSize: '1rem',
            }}
          >
            Whether you're a language enthusiast, a busy professional, or a digital nomad seeking cultural immersion, there's a place for you in our diverse and inclusive community.
          </Typography>

          {/* FAQ Accordion */}
          <Stack spacing={2}>
            {faqsData.map((faq, index) => (
              <Accordion
                key={index}
                sx={{
                  boxShadow: 0,
                  '&:before': { display: 'none' },
                  border: '1px solid rgba(0, 0, 0, 0.08)',
                  borderRadius: 3,
                  '&.Mui-expanded': { margin: 0 },
                }}
              >
                <AccordionSummary
                  expandIcon={
                    <Box sx={{ display: 'flex', gap: 0.5, opacity: 0.3 }}>
                      <Box
                        sx={{
                          width: 10,
                          height: 10,
                          borderRadius: 1,
                          bgcolor: '#000',
                        }}
                      />
                      <Box
                        sx={{
                          width: 10,
                          height: 10,
                          borderRadius: 1,
                          bgcolor: '#000',
                        }}
                      />
                    </Box>
                  }
                  sx={{ fontWeight: 600 }}
                >
                  <Typography
                    variant="h6"
                    sx={{
                      fontSize: { xs: '1rem', md: '1.1rem' },
                      fontWeight: 600,
                      color: colors.textPrimary,
                    }}
                  >
                    {faq.question}
                  </Typography>
                </AccordionSummary>
                <AccordionDetails>
                  <Typography variant="body1" sx={{ color: colors.textSecondary }}>
                    {faq.answer}
                  </Typography>
                </AccordionDetails>
              </Accordion>
            ))}
          </Stack>
          </Box>
        </Box>
      </Box>

      {/* Google Form Embed */}
      <Box sx={{ py: { xs: 6, md: 8 }, px: 2, bgcolor: colors.bgLight }}>
        <Box sx={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
          <Box sx={{ maxWidth: 640, width: '100%' }}>
            <iframe
              src="https://docs.google.com/forms/d/e/1FAIpQLSf9lsGQBH9wSDPzbNYzk_hXkJ-qRyp4Gry7qu893en0gcImKg/viewform?embedded=true"
              width="100%"
              height="1045"
              style={{ borderRadius: 8, border: 'none' }}
              title="Application Form"
            >
              Loading…
            </iframe>
          </Box>
        </Box>
      </Box>

      {/* Footer */}
      <Box
        sx={{
          py: 3,
          px: 2,
          bgcolor: '#fff',
          borderTop: '1px solid rgba(0, 0, 0, 0.05)',
        }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
          <Box sx={{ maxWidth: 1440, width: '100%', px: { xs: 2, md: 6 } }}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 2,
            }}
          >
            <Typography variant="caption" sx={{ color: colors.textSecondary }}>
              © 2024
            </Typography>
            <Typography
              variant="caption"
              sx={{ color: colors.textSecondary }}
            >
              <Box
                component="a"
                href="https://t.me/nelly_k"
                target="_blank"
                rel="noopener"
                sx={{ color: colors.accentBlue, textDecoration: 'underline' }}
              >
                Contact
              </Box>
            </Typography>
          </Box>
          </Box>
        </Box>
      </Box>
    </Box>
  )
}
