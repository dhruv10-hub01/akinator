import 'dotenv/config'
import mongoose from 'mongoose'
import { Character } from './models/Character.js'
import { Question } from './models/Question.js'
import { characterToText, embedText, EMBEDDING_MODEL } from './services/embeddings.js'

const mongoUri = process.env.MONGODB_URI
if (!mongoUri) { console.error('Missing MONGODB_URI'); process.exit(1) }

// ── 30 rich questions for maximum info gain ────────────────────────────────
const questions = [
  { key: 'isReal',      text: 'Is your character a real person?', type: 'boolean' },
  { key: 'isFictional', text: 'Is your character fictional?', type: 'boolean' },
  {
    key: 'gender', text: 'What is your character\'s gender?', type: 'categorical',
    options: ['male', 'female', 'non-binary'],
  },
  {
    key: 'profession', text: 'Which profession best matches your character?', type: 'categorical',
    options: ['actor','musician','politician','athlete','scientist','business','writer','fictional-hero','fictional-villain','animator','director','comedian'],
  },
  {
    key: 'nationality', text: 'What nationality is your character most associated with?', type: 'categorical',
    options: ['India','USA','UK','Canada','Germany','South Africa','Argentina','Brazil','France','Japan','Australia'],
  },
  {
    key: 'era', text: 'Which era best fits your character?', type: 'categorical',
    options: ['modern','1900s','ancient'],
  },
  { key: 'isFromMarvel',    text: 'Is your character from the Marvel universe?', type: 'boolean' },
  { key: 'isFromDC',        text: 'Is your character from the DC universe?', type: 'boolean' },
  { key: 'usesMagic',       text: 'Does your character use magic or supernatural powers?', type: 'boolean' },
  { key: 'isCricketer',     text: 'Is your character known for cricket?', type: 'boolean' },
  { key: 'isFootballer',    text: 'Is your character known for football (soccer)?', type: 'boolean' },
  { key: 'isSinger',        text: 'Is your character a singer or musician?', type: 'boolean' },
  { key: 'isHero',          text: 'Is your character considered a hero?', type: 'boolean' },
  { key: 'isVillain',       text: 'Is your character a villain?', type: 'boolean' },
  { key: 'hasSuperPowers',  text: 'Does your character have superpowers?', type: 'boolean' },
  { key: 'isFromBollywood', text: 'Is your character associated with Bollywood?', type: 'boolean' },
  { key: 'isFromHollywood', text: 'Is your character associated with Hollywood?', type: 'boolean' },
  { key: 'isAthlete',       text: 'Is your character a professional athlete?', type: 'boolean' },
  { key: 'isScientist',     text: 'Is your character a scientist or inventor?', type: 'boolean' },
  { key: 'isWriter',        text: 'Is your character an author or writer?', type: 'boolean' },
  { key: 'isPolitician',    text: 'Is your character a political leader?', type: 'boolean' },
  { key: 'isBillionaire',   text: 'Is your character a billionaire or extremely wealthy?', type: 'boolean' },
  { key: 'wearsCostume',    text: 'Does your character wear a distinctive costume or suit?', type: 'boolean' },
  { key: 'hasWeapon',       text: 'Is your character known for a specific weapon?', type: 'boolean' },
  { key: 'isAnimated',      text: 'Is your character from an animated show or movie?', type: 'boolean' },
  { key: 'isFromStarWars',  text: 'Is your character from Star Wars?', type: 'boolean' },
  { key: 'livesBefore2000', text: 'Did your character live or become famous before the year 2000?', type: 'boolean' },
  { key: 'isComedian',      text: 'Is your character known for comedy?', type: 'boolean' },
  {
    key: 'sport', text: 'What sport is your character known for?', type: 'categorical',
    options: ['cricket','football','tennis','basketball','boxing','formula1','none'],
  },
  { key: 'isIndian', text: 'Is your character Indian?', type: 'boolean' },
]

// ── 65 characters ──────────────────────────────────────────────────────────
const characters = [
  // ─ Marvel ─
  { name:'Iron Man',       isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'USA',      era:'modern', attributes:{ isFromMarvel:true, isFromDC:false, usesMagic:false, hasSuperPowers:true, isHero:true, isVillain:false, wearsCostume:true, hasWeapon:false, isFromStarWars:false, isBillionaire:true } },
  { name:'Spider-Man',     isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'USA',      era:'modern', attributes:{ isFromMarvel:true, isFromDC:false, usesMagic:false, hasSuperPowers:true, isHero:true, isVillain:false, wearsCostume:true, hasWeapon:false } },
  { name:'Thor',           isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'USA',      era:'modern', attributes:{ isFromMarvel:true, isFromDC:false, usesMagic:true, hasSuperPowers:true, isHero:true, isVillain:false, wearsCostume:true, hasWeapon:true } },
  { name:'Black Widow',    isReal:false, isFictional:true, gender:'female', profession:'fictional-hero',   nationality:'USA',      era:'modern', attributes:{ isFromMarvel:true, isFromDC:false, usesMagic:false, hasSuperPowers:false, isHero:true, isVillain:false, wearsCostume:true } },
  { name:'Thanos',         isReal:false, isFictional:true, gender:'male',   profession:'fictional-villain',nationality:'USA',      era:'modern', attributes:{ isFromMarvel:true, isFromDC:false, usesMagic:true, hasSuperPowers:true, isHero:false, isVillain:true, wearsCostume:true } },
  { name:'Doctor Strange', isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'USA',      era:'modern', attributes:{ isFromMarvel:true, isFromDC:false, usesMagic:true, hasSuperPowers:true, isHero:true, isVillain:false, wearsCostume:true } },
  { name:'Black Panther',  isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'USA',      era:'modern', attributes:{ isFromMarvel:true, isFromDC:false, usesMagic:false, hasSuperPowers:true, isHero:true, isVillain:false, wearsCostume:true } },

  // ─ DC ─
  { name:'Batman',         isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'USA',      era:'modern', attributes:{ isFromMarvel:false, isFromDC:true, usesMagic:false, hasSuperPowers:false, isHero:true, isVillain:false, wearsCostume:true, hasWeapon:false, isBillionaire:true } },
  { name:'Superman',       isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'USA',      era:'modern', attributes:{ isFromMarvel:false, isFromDC:true, usesMagic:false, hasSuperPowers:true, isHero:true, isVillain:false, wearsCostume:true } },
  { name:'Wonder Woman',   isReal:false, isFictional:true, gender:'female', profession:'fictional-hero',   nationality:'USA',      era:'modern', attributes:{ isFromMarvel:false, isFromDC:true, usesMagic:true, hasSuperPowers:true, isHero:true, isVillain:false, wearsCostume:true, hasWeapon:true } },
  { name:'The Joker',      isReal:false, isFictional:true, gender:'male',   profession:'fictional-villain',nationality:'USA',      era:'modern', attributes:{ isFromMarvel:false, isFromDC:true, usesMagic:false, hasSuperPowers:false, isHero:false, isVillain:true, isComedian:true } },
  { name:'Aquaman',        isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'USA',      era:'modern', attributes:{ isFromMarvel:false, isFromDC:true, usesMagic:false, hasSuperPowers:true, isHero:true, isVillain:false, wearsCostume:true } },

  // ─ Other Fictional ─
  { name:'Harry Potter',   isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'UK',       era:'modern', attributes:{ usesMagic:true, isFromMarvel:false, isFromDC:false, isFromStarWars:false, hasSuperPowers:true, isHero:true, wearsCostume:false } },
  { name:'Hermione Granger',isReal:false,isFictional:true, gender:'female', profession:'fictional-hero',   nationality:'UK',       era:'modern', attributes:{ usesMagic:true, isFromMarvel:false, isFromDC:false, isFromStarWars:false, isHero:true } },
  { name:'Darth Vader',    isReal:false, isFictional:true, gender:'male',   profession:'fictional-villain',nationality:'USA',      era:'modern', attributes:{ usesMagic:true, isFromMarvel:false, isFromDC:false, isFromStarWars:true, hasSuperPowers:true, isVillain:true, wearsCostume:true, hasWeapon:true } },
  { name:'Luke Skywalker', isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'USA',      era:'modern', attributes:{ usesMagic:true, isFromMarvel:false, isFromDC:false, isFromStarWars:true, hasSuperPowers:true, isHero:true, hasWeapon:true } },
  { name:'Yoda',           isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'USA',      era:'modern', attributes:{ usesMagic:true, isFromMarvel:false, isFromDC:false, isFromStarWars:true, hasSuperPowers:true, isHero:true } },
  { name:'Sherlock Holmes',isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'UK',       era:'1900s',  attributes:{ usesMagic:false, isFromMarvel:false, isFromDC:false, isHero:true, isScientist:false, isWriter:false } },
  { name:'James Bond',     isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'UK',       era:'modern', attributes:{ usesMagic:false, isFromMarvel:false, isFromDC:false, isHero:true, hasSuperPowers:false, wearsCostume:false, hasWeapon:true } },
  { name:'Gollum',         isReal:false, isFictional:true, gender:'male',   profession:'fictional-villain',nationality:'UK',       era:'ancient',attributes:{ usesMagic:false, isFromMarvel:false, isFromDC:false, isFromStarWars:false, isVillain:true } },

  // ─ Animated ─
  { name:'Mickey Mouse',   isReal:false, isFictional:true, gender:'male',   profession:'animator',         nationality:'USA',      era:'1900s',  attributes:{ isAnimated:true, isFromMarvel:false, isFromDC:false, usesMagic:false, isHero:true, isVillain:false } },
  { name:'Shrek',          isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'USA',      era:'modern', attributes:{ isAnimated:true, isFromMarvel:false, isFromDC:false, usesMagic:false, isHero:true, isVillain:false } },
  { name:'Simba',          isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'USA',      era:'modern', attributes:{ isAnimated:true, isFromMarvel:false, isFromDC:false, usesMagic:false, isHero:true } },
  { name:'Goku',           isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'Japan',    era:'modern', attributes:{ isAnimated:true, isFromMarvel:false, isFromDC:false, usesMagic:false, hasSuperPowers:true, isHero:true, wearsCostume:true } },
  { name:'Naruto Uzumaki', isReal:false, isFictional:true, gender:'male',   profession:'fictional-hero',   nationality:'Japan',    era:'modern', attributes:{ isAnimated:true, isFromMarvel:false, isFromDC:false, usesMagic:true, hasSuperPowers:true, isHero:true, wearsCostume:true } },

  // ─ Bollywood Actors ─
  { name:'Shah Rukh Khan',   isReal:true, isFictional:false, gender:'male',   profession:'actor', nationality:'India', era:'modern', attributes:{ isFromBollywood:true, isFromHollywood:false, isSinger:false, isIndian:true } },
  { name:'Amitabh Bachchan', isReal:true, isFictional:false, gender:'male',   profession:'actor', nationality:'India', era:'modern', attributes:{ isFromBollywood:true, isFromHollywood:false, isSinger:false, isIndian:true } },
  { name:'Priyanka Chopra',  isReal:true, isFictional:false, gender:'female', profession:'actor', nationality:'India', era:'modern', attributes:{ isFromBollywood:true, isFromHollywood:true,  isSinger:false, isIndian:true } },
  { name:'Deepika Padukone', isReal:true, isFictional:false, gender:'female', profession:'actor', nationality:'India', era:'modern', attributes:{ isFromBollywood:true, isFromHollywood:false, isSinger:false, isIndian:true } },
  { name:'Ranveer Singh',    isReal:true, isFictional:false, gender:'male',   profession:'actor', nationality:'India', era:'modern', attributes:{ isFromBollywood:true, isFromHollywood:false, isSinger:false, isIndian:true } },
  { name:'Salman Khan',      isReal:true, isFictional:false, gender:'male',   profession:'actor', nationality:'India', era:'modern', attributes:{ isFromBollywood:true, isFromHollywood:false, isSinger:false, isIndian:true } },
  { name:'Aamir Khan',       isReal:true, isFictional:false, gender:'male',   profession:'actor', nationality:'India', era:'modern', attributes:{ isFromBollywood:true, isFromHollywood:false, isSinger:false, isIndian:true } },
  { name:'Katrina Kaif',     isReal:true, isFictional:false, gender:'female', profession:'actor', nationality:'UK',    era:'modern', attributes:{ isFromBollywood:true, isFromHollywood:false, isSinger:false, isIndian:false } },

  // ─ Hollywood Actors ─
  { name:'Leonardo DiCaprio', isReal:true, isFictional:false, gender:'male',   profession:'actor', nationality:'USA', era:'modern', attributes:{ isFromBollywood:false, isFromHollywood:true, isSinger:false } },
  { name:'Tom Cruise',        isReal:true, isFictional:false, gender:'male',   profession:'actor', nationality:'USA', era:'modern', attributes:{ isFromBollywood:false, isFromHollywood:true, isSinger:false } },
  { name:'Scarlett Johansson',isReal:true, isFictional:false, gender:'female', profession:'actor', nationality:'USA', era:'modern', attributes:{ isFromBollywood:false, isFromHollywood:true, isSinger:false } },
  { name:'Dwayne Johnson',    isReal:true, isFictional:false, gender:'male',   profession:'actor', nationality:'USA', era:'modern', attributes:{ isFromBollywood:false, isFromHollywood:true, isSinger:false, isAthlete:true } },
  { name:'Keanu Reeves',      isReal:true, isFictional:false, gender:'male',   profession:'actor', nationality:'Canada', era:'modern', attributes:{ isFromBollywood:false, isFromHollywood:true, isSinger:false } },

  // ─ Musicians ─
  { name:'Taylor Swift',    isReal:true, isFictional:false, gender:'female', profession:'musician', nationality:'USA',   era:'modern', attributes:{ isSinger:true, isFromBollywood:false, isFromHollywood:false } },
  { name:'Ed Sheeran',      isReal:true, isFictional:false, gender:'male',   profession:'musician', nationality:'UK',    era:'modern', attributes:{ isSinger:true } },
  { name:'A. R. Rahman',    isReal:true, isFictional:false, gender:'male',   profession:'musician', nationality:'India', era:'modern', attributes:{ isSinger:false, isFromBollywood:true, isIndian:true } },
  { name:'Arijit Singh',    isReal:true, isFictional:false, gender:'male',   profession:'musician', nationality:'India', era:'modern', attributes:{ isSinger:true, isFromBollywood:true, isIndian:true } },
  { name:'Beyoncé',         isReal:true, isFictional:false, gender:'female', profession:'musician', nationality:'USA',   era:'modern', attributes:{ isSinger:true } },
  { name:'Eminem',          isReal:true, isFictional:false, gender:'male',   profession:'musician', nationality:'USA',   era:'modern', attributes:{ isSinger:true } },
  { name:'Michael Jackson', isReal:true, isFictional:false, gender:'male',   profession:'musician', nationality:'USA',   era:'1900s',  attributes:{ isSinger:true, livesBefore2000:true } },

  // ─ Politicians ─
  { name:'Narendra Modi',   isReal:true, isFictional:false, gender:'male', profession:'politician', nationality:'India', era:'modern', attributes:{ isPolitician:true, isIndian:true } },
  { name:'Barack Obama',    isReal:true, isFictional:false, gender:'male', profession:'politician', nationality:'USA',   era:'modern', attributes:{ isPolitician:true } },
  { name:'Donald Trump',    isReal:true, isFictional:false, gender:'male', profession:'politician', nationality:'USA',   era:'modern', attributes:{ isPolitician:true, isBillionaire:true } },
  { name:'Mahatma Gandhi',  isReal:true, isFictional:false, gender:'male', profession:'politician', nationality:'India', era:'1900s',  attributes:{ isPolitician:true, livesBefore2000:true, isIndian:true } },
  { name:'Winston Churchill',isReal:true,isFictional:false, gender:'male', profession:'politician', nationality:'UK',    era:'1900s',  attributes:{ isPolitician:true, livesBefore2000:true } },

  // ─ Indian Athletes ─
  { name:'Virat Kohli',     isReal:true, isFictional:false, gender:'male',   profession:'athlete', nationality:'India', era:'modern', attributes:{ isCricketer:true, isFootballer:false, sport:'cricket', isAthlete:true, isIndian:true } },
  { name:'Sachin Tendulkar',isReal:true, isFictional:false, gender:'male',   profession:'athlete', nationality:'India', era:'modern', attributes:{ isCricketer:true, isFootballer:false, sport:'cricket', isAthlete:true, isIndian:true } },
  { name:'MS Dhoni',        isReal:true, isFictional:false, gender:'male',   profession:'athlete', nationality:'India', era:'modern', attributes:{ isCricketer:true, isFootballer:false, sport:'cricket', isAthlete:true, isIndian:true } },
  { name:'Rohit Sharma',    isReal:true, isFictional:false, gender:'male',   profession:'athlete', nationality:'India', era:'modern', attributes:{ isCricketer:true, isFootballer:false, sport:'cricket', isAthlete:true, isIndian:true } },
  { name:'PV Sindhu',       isReal:true, isFictional:false, gender:'female', profession:'athlete', nationality:'India', era:'modern', attributes:{ isCricketer:false, isFootballer:false, sport:'none', isAthlete:true, isIndian:true } },

  // ─ World Athletes ─
  { name:'Cristiano Ronaldo',isReal:true,isFictional:false, gender:'male',   profession:'athlete', nationality:'UK',       era:'modern', attributes:{ isFootballer:true, isCricketer:false, sport:'football', isAthlete:true } },
  { name:'Lionel Messi',    isReal:true, isFictional:false, gender:'male',   profession:'athlete', nationality:'Argentina',era:'modern', attributes:{ isFootballer:true, isCricketer:false, sport:'football', isAthlete:true } },
  { name:'Serena Williams', isReal:true, isFictional:false, gender:'female', profession:'athlete', nationality:'USA',      era:'modern', attributes:{ isFootballer:false, isCricketer:false, sport:'tennis', isAthlete:true } },
  { name:'Roger Federer',   isReal:true, isFictional:false, gender:'male',   profession:'athlete', nationality:'Germany',  era:'modern', attributes:{ isFootballer:false, isCricketer:false, sport:'tennis', isAthlete:true } },
  { name:'Usain Bolt',      isReal:true, isFictional:false, gender:'male',   profession:'athlete', nationality:'USA',      era:'modern', attributes:{ isFootballer:false, isCricketer:false, sport:'none', isAthlete:true } },
  { name:'Michael Jordan',  isReal:true, isFictional:false, gender:'male',   profession:'athlete', nationality:'USA',      era:'modern', attributes:{ isFootballer:false, isCricketer:false, sport:'basketball', isAthlete:true } },

  // ─ Scientists / Business ─
  { name:'Albert Einstein', isReal:true, isFictional:false, gender:'male', profession:'scientist', nationality:'Germany', era:'1900s',  attributes:{ isScientist:true, livesBefore2000:true } },
  { name:'Isaac Newton',    isReal:true, isFictional:false, gender:'male', profession:'scientist', nationality:'UK',      era:'ancient',attributes:{ isScientist:true, livesBefore2000:true } },
  { name:'Elon Musk',       isReal:true, isFictional:false, gender:'male', profession:'business',  nationality:'South Africa', era:'modern', attributes:{ isBillionaire:true, isScientist:false } },
  { name:'Bill Gates',      isReal:true, isFictional:false, gender:'male', profession:'business',  nationality:'USA',     era:'modern', attributes:{ isBillionaire:true } },
  { name:'Steve Jobs',      isReal:true, isFictional:false, gender:'male', profession:'business',  nationality:'USA',     era:'modern', attributes:{ isBillionaire:true, livesBefore2000:false } },
  { name:'J. K. Rowling',   isReal:true, isFictional:false, gender:'female',profession:'writer',   nationality:'UK',      era:'modern', attributes:{ isWriter:true } },
  { name:'William Shakespeare',isReal:true,isFictional:false,gender:'male',profession:'writer',   nationality:'UK',      era:'ancient',attributes:{ isWriter:true, livesBefore2000:true } },
]

async function main() {
  await mongoose.connect(mongoUri)
  console.log('Connected to MongoDB')

  await Question.deleteMany({})
  await Character.deleteMany({})

  await Question.insertMany(questions.map(q => ({ ...q, enabled: true, weight: 1 })))
  console.log(`✓ Seeded ${questions.length} questions`)

  await Character.insertMany(characters)
  console.log(`✓ Seeded ${characters.length} characters`)

  // Best-effort embeddings
  const docs = await Character.find({}).lean()
  let embCount = 0
  for (const c of docs) {
    const text = characterToText(c)
    const emb = await embedText(text)
    if (!emb) continue
    await Character.updateOne({ _id: c._id }, { $set: { embedding: emb, embeddingModel: EMBEDDING_MODEL } })
    embCount++
  }
  console.log(`✓ Generated embeddings for ${embCount}/${docs.length} characters`)
  await mongoose.disconnect()
  console.log('Done!')
}

main().catch(e => { console.error(e); process.exit(1) })
