import type { VocabItem } from '#lib/types/domain';

/**
 * Core high-frequency words (roughly HSK 1–2) added in curriculum v4.
 * IDs are derived from position, so only ever append to a list — never reorder or remove rows.
 */
type PackRow = [
	hanzi: string,
	pinyin: string,
	tones: string,
	meaning: string,
	example: string,
	exampleEn: string,
	category?: string
];

const PHASE_0_CORE: PackRow[] = [
	['我', 'wǒ', '3', 'I / me', '我是学生。', 'I am a student.'],
	['你', 'nǐ', '3', 'You', '你好吗？', 'How are you?'],
	['他', 'tā', '1', 'He / him', '他是我的朋友。', 'He is my friend.'],
	['她', 'tā', '1', 'She / her', '她是老师。', 'She is a teacher.'],
	['是', 'shì', '4', 'To be (am / is / are)', '这是我的书。', 'This is my book.'],
	['不', 'bù', '4', 'Not / no', '我不喝咖啡。', 'I do not drink coffee.'],
	['有', 'yǒu', '3', 'To have / there is', '我有一个问题。', 'I have a question.'],
	['好', 'hǎo', '3', 'Good / okay', '今天天气很好。', 'The weather is very good today.'],
	['很', 'hěn', '3', 'Very', '中文很有意思。', 'Chinese is very interesting.'],
	['这', 'zhè', '4', 'This', '这是什么？', 'What is this?'],
	['那', 'nà', '4', 'That', '那是我的手机。', 'That is my phone.'],
	['人', 'rén', '2', 'Person / people', '你是哪国人？', 'Which country are you from?'],
	['水', 'shuǐ', '3', 'Water', '我想喝水。', 'I want to drink water.'],
	['茶', 'chá', '2', 'Tea', '你喝茶还是咖啡？', 'Do you drink tea or coffee?'],
	['一', 'yī', '1', 'One', '我要一杯茶。', 'I want one cup of tea.'],
	['二', 'èr', '4', 'Two (counting)', '今天是二月二号。', 'Today is February 2nd.'],
	['三', 'sān', '1', 'Three', '现在三点。', 'It is three o’clock now.'],
	['对不起', 'duìbuqǐ', '4+0+3', 'Sorry', '对不起，我来晚了。', 'Sorry, I am late.'],
	['什么', 'shénme', '2+0', 'What', '你叫什么名字？', 'What is your name?'],
	['吗', 'ma', '0', 'Yes/no question particle', '你是中国人吗？', 'Are you Chinese?']
];

const PHASE_1_CORE: PackRow[] = [
	// People
	['我们', 'wǒmen', '3+0', 'We / us', '我们一起学中文吧。', 'Let’s learn Chinese together.'],
	['朋友', 'péngyou', '2+0', 'Friend', '我和朋友去吃饭。', 'I am going to eat with a friend.'],
	['老师', 'lǎoshī', '3+1', 'Teacher', '老师说得很清楚。', 'The teacher speaks very clearly.'],
	['学生', 'xuésheng', '2+0', 'Student', '他是大学的学生。', 'He is a university student.'],
	['爸爸', 'bàba', '4+0', 'Dad', '我爸爸在医院工作。', 'My dad works at a hospital.'],
	['妈妈', 'māma', '1+0', 'Mum', '妈妈做的菜很好吃。', 'The food my mum makes is delicious.'],
	['孩子', 'háizi', '2+0', 'Child', '他们有两个孩子。', 'They have two children.'],
	['先生', 'xiānsheng', '1+0', 'Mr. / sir / husband', '王先生在吗？', 'Is Mr. Wang here?'],
	['名字', 'míngzi', '2+0', 'Name', '你的中文名字是什么？', 'What is your Chinese name?'],
	['家', 'jiā', '1', 'Home / family', '我晚上在家吃饭。', 'I eat at home in the evening.'],
	// Question words
	['谁', 'shéi', '2', 'Who', '那个人是谁？', 'Who is that person?'],
	['哪儿', 'nǎr', '3', 'Where', '洗手间在哪儿？', 'Where is the restroom?', 'Travel'],
	['怎么', 'zěnme', '3+0', 'How', '这个字怎么读？', 'How do you read this character?'],
	['为什么', 'wèishénme', '4+2+0', 'Why', '你为什么学中文？', 'Why are you learning Chinese?'],
	['几', 'jǐ', '3', 'How many (small numbers)', '现在几点？', 'What time is it now?'],
	['多少', 'duōshao', '1+0', 'How much / how many', '你们公司有多少人？', 'How many people are in your company?'],
	// Core verbs
	['吃', 'chī', '1', 'To eat', '你想吃什么？', 'What do you want to eat?'],
	['喝', 'hē', '1', 'To drink', '他喜欢喝绿茶。', 'He likes to drink green tea.'],
	['看', 'kàn', '4', 'To look / watch / read', '我晚上看书。', 'I read in the evening.'],
	['听', 'tīng', '1', 'To listen', '我每天听中文歌。', 'I listen to Chinese songs every day.'],
	['说', 'shuō', '1', 'To speak / say', '你会说英语吗？', 'Can you speak English?'],
	['读', 'dú', '2', 'To read aloud / study', '请再读一次。', 'Please read it once more.'],
	['写', 'xiě', '3', 'To write', '我会写这个字。', 'I can write this character.'],
	['学习', 'xuéxí', '2+2', 'To study / learn', '我每天学习三十分钟。', 'I study for thirty minutes every day.'],
	['去', 'qù', '4', 'To go', '我明天去北京。', 'I am going to Beijing tomorrow.', 'Travel'],
	['来', 'lái', '2', 'To come', '你什么时候来？', 'When are you coming?'],
	['回', 'huí', '2', 'To return', '我六点回家。', 'I go home at six.'],
	['坐', 'zuò', '4', 'To sit / take (transport)', '我们坐地铁去吧。', 'Let’s take the subway.', 'Travel'],
	['买', 'mǎi', '3', 'To buy', '我想买一张票。', 'I want to buy a ticket.'],
	['卖', 'mài', '4', 'To sell', '这家店卖水果。', 'This shop sells fruit.'],
	['想', 'xiǎng', '3', 'To want to / think / miss', '我想休息一下。', 'I want to rest for a bit.'],
	['要', 'yào', '4', 'To want / need', '我要两个包子。', 'I want two steamed buns.'],
	['喜欢', 'xǐhuan', '3+0', 'To like', '我很喜欢这个城市。', 'I really like this city.'],
	['爱', 'ài', '4', 'To love', '我爱我的家。', 'I love my family.'],
	['知道', 'zhīdào', '1+4', 'To know (a fact)', '我不知道他在哪儿。', 'I do not know where he is.'],
	['认识', 'rènshi', '4+0', 'To know (a person)', '很高兴认识你。', 'Nice to meet you.'],
	['觉得', 'juéde', '2+0', 'To feel / think', '我觉得中文不难。', 'I do not think Chinese is hard.'],
	['帮', 'bāng', '1', 'To help', '你能帮我吗？', 'Can you help me?'],
	['给', 'gěi', '3', 'To give / for', '请给我菜单。', 'Please give me the menu.'],
	['做', 'zuò', '4', 'To do / make', '你周末做什么？', 'What do you do on weekends?'],
	['住', 'zhù', '4', 'To live / stay', '我住在上海。', 'I live in Shanghai.'],
	['等', 'děng', '3', 'To wait', '请等一下。', 'Please wait a moment.'],
	['会', 'huì', '4', 'Can (learned skill) / will', '我会说一点中文。', 'I can speak a little Chinese.'],
	['能', 'néng', '2', 'Can / be able to', '你能说慢一点吗？', 'Could you speak a bit slower?'],
	['可以', 'kěyǐ', '3+3', 'May / can (permission)', '这里可以拍照吗？', 'May I take photos here?', 'Travel'],
	// Time
	['今天', 'jīntiān', '1+1', 'Today', '今天星期几？', 'What day is it today?'],
	['明天', 'míngtiān', '2+1', 'Tomorrow', '明天我不上班。', 'I am not working tomorrow.'],
	['昨天', 'zuótiān', '2+1', 'Yesterday', '昨天我很忙。', 'I was very busy yesterday.'],
	['现在', 'xiànzài', '4+4', 'Now', '你现在有时间吗？', 'Do you have time now?'],
	['早上', 'zǎoshang', '3+0', 'Morning', '早上好！', 'Good morning!'],
	['晚上', 'wǎnshang', '3+0', 'Evening / night', '晚上一起吃饭吧。', 'Let’s have dinner together tonight.'],
	['时间', 'shíjiān', '2+1', 'Time', '我没有时间。', 'I do not have time.'],
	['年', 'nián', '2', 'Year', '我学中文一年了。', 'I have been learning Chinese for a year.'],
	['月', 'yuè', '4', 'Month / moon', '我下个月去中国。', 'I am going to China next month.'],
	['星期', 'xīngqī', '1+1', 'Week', '一个星期有七天。', 'There are seven days in a week.'],
	['点', 'diǎn', '3', 'O’clock / a little', '我们七点见。', 'See you at seven.'],
	// Describing
	['大', 'dà', '4', 'Big', '这个房间很大。', 'This room is big.'],
	['小', 'xiǎo', '3', 'Small', '这件衣服太小了。', 'This piece of clothing is too small.'],
	['多', 'duō', '1', 'Many / much', '今天人很多。', 'There are a lot of people today.'],
	['少', 'shǎo', '3', 'Few / little', '请少放一点辣椒。', 'Please put in a little less chilli.'],
	['贵', 'guì', '4', 'Expensive', '太贵了，便宜一点吧。', 'Too expensive — a bit cheaper, please.', 'Travel'],
	['便宜', 'piányi', '2+0', 'Cheap', '这里的水果很便宜。', 'The fruit here is cheap.', 'Travel'],
	['热', 'rè', '4', 'Hot', '今天很热。', 'It is hot today.'],
	['冷', 'lěng', '3', 'Cold', '北京的冬天很冷。', 'Winter in Beijing is cold.'],
	['忙', 'máng', '2', 'Busy', '你最近忙吗？', 'Have you been busy lately?'],
	['累', 'lèi', '4', 'Tired', '我今天有点儿累。', 'I am a bit tired today.'],
	['高兴', 'gāoxìng', '1+4', 'Happy', '见到你很高兴。', 'I am happy to see you.'],
	['漂亮', 'piàoliang', '4+0', 'Pretty', '这个地方真漂亮。', 'This place is really pretty.'],
	['好吃', 'hǎochī', '3+1', 'Delicious', '这个菜真好吃！', 'This dish is really delicious!'],
	['都', 'dōu', '1', 'All / both', '我们都喜欢喝茶。', 'We all like drinking tea.'],
	['也', 'yě', '3', 'Also', '我也想去。', 'I want to go too.'],
	['太', 'tài', '4', 'Too (excessively)', '太好了！', 'That’s great!'],
	// Places, things, food
	['饭', 'fàn', '4', 'Meal / cooked rice', '你吃饭了吗？', 'Have you eaten?'],
	['菜', 'cài', '4', 'Dish / vegetable', '我们点三个菜吧。', 'Let’s order three dishes.'],
	['水果', 'shuǐguǒ', '3+3', 'Fruit', '我每天吃水果。', 'I eat fruit every day.'],
	['书', 'shū', '1', 'Book', '这本书很有名。', 'This book is famous.'],
	['钱', 'qián', '2', 'Money', '我没带钱。', 'I did not bring any money.'],
	['东西', 'dōngxi', '1+0', 'Thing / stuff', '我去超市买东西。', 'I am going to the supermarket to buy things.'],
	['衣服', 'yīfu', '1+0', 'Clothes', '你的衣服很好看。', 'Your clothes look nice.'],
	['医院', 'yīyuàn', '1+4', 'Hospital', '医院离这儿远吗？', 'Is the hospital far from here?', 'Travel'],
	['学校', 'xuéxiào', '2+4', 'School', '学校在公园旁边。', 'The school is next to the park.'],
	['商店', 'shāngdiàn', '1+4', 'Shop', '商店几点开门？', 'What time does the shop open?'],
	['饭店', 'fàndiàn', '4+4', 'Restaurant', '这家饭店很好吃。', 'The food at this restaurant is great.', 'Travel'],
	['火车站', 'huǒchēzhàn', '3+1+4', 'Train station', '请问，火车站怎么走？', 'Excuse me, how do I get to the train station?', 'Travel'],
	['飞机', 'fēijī', '1+1', 'Airplane', '我的飞机三点起飞。', 'My plane takes off at three.', 'Travel'],
	['出租车', 'chūzūchē', '1+1+1', 'Taxi', '我们坐出租车去吧。', 'Let’s go by taxi.', 'Travel'],
	['护照', 'hùzhào', '4+4', 'Passport', '请给我看一下您的护照。', 'Please show me your passport.', 'Travel'],
	['房间', 'fángjiān', '2+1', 'Room', '我订了一个房间。', 'I booked a room.', 'Travel'],
	['公司', 'gōngsī', '1+1', 'Company', '我们公司在北京。', 'Our company is in Beijing.', 'Work'],
	['问题', 'wèntí', '4+2', 'Question / problem', '没问题！', 'No problem!', 'Work']
];

function buildPack(prefix: string, phaseId: string, rows: PackRow[]): VocabItem[] {
	return rows.map(([hanzi, pinyin, tones, meaning, example, exampleEn, category], i) => ({
		id: `${prefix}-${String(i + 1).padStart(3, '0')}`,
		hanzi,
		pinyin,
		tones,
		meaning,
		category: category ?? 'Everyday',
		phaseId,
		example,
		exampleEn,
		mastery: 0,
		nextReview: null
	}));
}

export const CORE_VOCAB_PACK: VocabItem[] = [
	...buildPack('vp0', 'phase-0', PHASE_0_CORE),
	...buildPack('vp1', 'phase-1', PHASE_1_CORE)
];
