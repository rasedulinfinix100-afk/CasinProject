'use client';

import {createContext,useCallback,useContext,useEffect,useMemo,useState,type ReactNode} from 'react';

export type Language='en'|'bn';
type LanguageContextValue={language:Language;setLanguage:(language:Language)=>void;t:(text:string)=>string};
const LanguageContext=createContext<LanguageContextValue|null>(null);

const bn:Record<string,string>={
'Home':'হোম','Games':'গেমস','Jackpot':'জ্যাকপট','Profile':'প্রোফাইল','Login':'লগইন','Sign up':'নিবন্ধন',
'Your Account':'আপনার অ্যাকাউন্ট','Loading account…':'অ্যাকাউন্ট লোড হচ্ছে…','Game ID':'গেম আইডি','PLAYER':'প্লেয়ার','LEVEL':'লেভেল','Coming soon':'শীঘ্রই আসছে','Total Balance':'মোট ব্যালেন্স',
'Deposit':'ডিপোজিট','Withdraw':'উত্তোলন','Transactions':'লেনদেন','Bet History':'বেটের ইতিহাস','Game History':'গেমের ইতিহাস','Referral':'রেফারেল',
'Do Not Disturb':'বিরক্ত করবেন না','Security':'নিরাপত্তা','Password and sessions':'পাসওয়ার্ড ও সেশন','Change Password':'পাসওয়ার্ড পরিবর্তন','Update your account password':'অ্যাকাউন্টের পাসওয়ার্ড আপডেট করুন',
'Language':'ভাষা','English':'ইংরেজি','বাংলা':'বাংলা','Sound':'সাউন্ড','Help & Support':'সহায়তা ও সাপোর্ট','Log out':'লগ আউট','Sign out of your account':'অ্যাকাউন্ট থেকে সাইন আউট করুন',
'Personal Details':'ব্যক্তিগত তথ্য','Submit your account information carefully. Once submitted, only an administrator can change it.':'আপনার অ্যাকাউন্টের তথ্য সতর্কতার সঙ্গে জমা দিন। জমা দেওয়ার পর শুধুমাত্র অ্যাডমিন এটি পরিবর্তন করতে পারবেন।',
'Full Name':'পূর্ণ নাম','Mobile Number':'মোবাইল নম্বর','Email Address':'ইমেইল ঠিকানা','Full Address':'সম্পূর্ণ ঠিকানা','Birth Date':'জন্ম তারিখ','Submit Details':'তথ্য জমা দিন','Submitting…':'জমা হচ্ছে…',
'Details submitted':'তথ্য জমা হয়েছে','Your information is locked and cannot be edited by your account.':'আপনার তথ্য লক করা হয়েছে এবং আপনার অ্যাকাউন্ট থেকে সম্পাদনা করা যাবে না।','For corrections, please contact an administrator.':'সংশোধনের জন্য অ্যাডমিনের সঙ্গে যোগাযোগ করুন।',
'Enter your full name':'আপনার পূর্ণ নাম লিখুন','Enter your email address':'আপনার ইমেইল ঠিকানা লিখুন','House, road, area, city and district':'বাড়ি, রাস্তা, এলাকা, শহর ও জেলা',
'Your registered number is detected automatically. You can submit these details only once.':'আপনার নিবন্ধিত নম্বর স্বয়ংক্রিয়ভাবে শনাক্ত করা হবে। এই তথ্য একবারই জমা দিতে পারবেন।',
'Loading your account details…':'আপনার অ্যাকাউন্টের তথ্য লোড হচ্ছে…','Unable to load your account profile. Please try again later.':'অ্যাকাউন্টের তথ্য লোড করা যায়নি। পরে আবার চেষ্টা করুন।',
'Your details have been submitted and locked successfully.':'আপনার তথ্য সফলভাবে জমা ও লক করা হয়েছে।','Your details have already been submitted. They cannot be changed.':'আপনার তথ্য ইতিমধ্যে জমা হয়েছে। এগুলো পরিবর্তন করা যাবে না।',
'Submission failed. Your details may already be locked; please reload the page.':'জমা দেওয়া যায়নি। আপনার তথ্য ইতিমধ্যে লক হয়ে থাকতে পারে; পেইজটি রিলোড করুন।',
'New Password':'নতুন পাসওয়ার্ড','Confirm New Password':'নতুন পাসওয়ার্ড নিশ্চিত করুন','Cancel':'বাতিল','Update Password':'পাসওয়ার্ড আপডেট করুন','Updating…':'আপডেট হচ্ছে…',
'Password must be at least 8 characters long.':'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।','The passwords do not match.':'পাসওয়ার্ড দুটি মেলেনি।','Your session has expired. Please log in again.':'আপনার সেশন শেষ হয়েছে। আবার লগইন করুন।',
'Your password has been changed successfully.':'আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।','Password could not be changed. Please try again.':'পাসওয়ার্ড পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।',
'Log out?':'লগ আউট করবেন?','Are you sure you want to log out of your account?':'আপনি কি নিশ্চিত যে অ্যাকাউন্ট থেকে লগ আউট করতে চান?','Logging out…':'লগ আউট হচ্ছে…','Yes, Log out':'হ্যাঁ, লগ আউট','Logout failed. Please check your connection and try again.':'লগ আউট ব্যর্থ হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
'Back to home':'হোমে ফিরে যান','Page not found':'পেইজ পাওয়া যায়নি','The page you are looking for doesn’t exist or may have moved.':'আপনি যে পেইজটি খুঁজছেন সেটি নেই অথবা সরানো হয়েছে।',
'Notifications':'নোটিফিকেশন','Updates about your account and activity':'আপনার অ্যাকাউন্ট ও কার্যক্রমের আপডেট','unread':'অপঠিত','Mark all as read':'সব পড়া হয়েছে হিসেবে চিহ্নিত করুন','Loading notifications…':'নোটিফিকেশন লোড হচ্ছে…','Unable to load notifications':'নোটিফিকেশন লোড করা যায়নি','Retry':'আবার চেষ্টা করুন','You’re all caught up':'সব নোটিফিকেশন দেখা হয়েছে','New account and promotion updates will appear here.':'নতুন অ্যাকাউন্ট ও প্রমোশনের আপডেট এখানে দেখা যাবে।','View Promotion':'প্রমোশন দেখুন',
'Deposit History':'ডিপোজিটের ইতিহাস','Withdrawal History':'উত্তোলনের ইতিহাস','Wallet Balance':'ওয়ালেট ব্যালেন্স','Select Payment Method':'পেমেন্ট পদ্ধতি নির্বাচন করুন','Deposit Amount':'ডিপোজিটের পরিমাণ','View Bonus Details':'বোনাসের বিস্তারিত দেখুন','Bonus Details':'বোনাসের বিস্তারিত','Done':'সম্পন্ন','Payment Instructions':'পেমেন্ট নির্দেশনা','Receiver Number':'গ্রহণকারীর নম্বর','Copy Number':'নম্বর কপি করুন','Copied':'কপি হয়েছে','Payment Reference / Transaction ID':'পেমেন্ট রেফারেন্স / ট্রানজ্যাকশন আইডি','Sender Account / Mobile Number':'প্রেরকের অ্যাকাউন্ট / মোবাইল নম্বর','Submit Deposit Request':'ডিপোজিট অনুরোধ জমা দিন','Processing':'প্রক্রিয়াধীন','Verify Your Transaction..':'আপনার লেনদেন যাচাই করা হচ্ছে..','Successfully Verified..':'সফলভাবে যাচাই হয়েছে..',
'Withdrawal Amount':'উত্তোলনের পরিমাণ','Available Balance':'ব্যবহারযোগ্য ব্যালেন্স','Select Withdrawal Method':'উত্তোলনের পদ্ধতি নির্বাচন করুন','Submit Withdrawal Request':'উত্তোলনের অনুরোধ জমা দিন','Withdrawal History':'উত্তোলনের ইতিহাস','Transaction History':'লেনদেনের ইতিহাস','View your Deposit and Withdrawal records.':'আপনার ডিপোজিট ও উত্তোলনের রেকর্ড দেখুন।',
'No deposit requests yet.':'এখনো কোনো ডিপোজিট অনুরোধ নেই।','No withdrawal requests yet.':'এখনো কোনো উত্তোলনের অনুরোধ নেই।','No deposit methods are currently available. Please check again later.':'এখন কোনো ডিপোজিট পদ্ধতি उपलब्ध নেই। পরে আবার দেখুন।',
'No withdrawal methods are currently available.':'এখন কোনো উত্তোলন পদ্ধতি উপলব্ধ নেই।','Loading deposit methods…':'ডিপোজিট পদ্ধতি লোড হচ্ছে…','Loading…':'লোড হচ্ছে…',
'Deposit Turnover':'ডিপোজিট টার্নওভার','Required':'প্রয়োজনীয়','Completed':'সম্পন্ন','Remaining':'বাকি','Status':'অবস্থা','Reference':'রেফারেন্স','Bonus':'বোনাস',
'No transactions yet':'এখনো কোনো লেনদেন নেই','Refresh':'রিফ্রেশ','Back':'ফিরে যান','WALLET ACTIVITY':'ওয়ালেট কার্যক্রম','records':'টি রেকর্ড','No deposit transactions yet':'এখনো কোনো ডিপোজিট লেনদেন নেই','No withdrawal transactions yet':'এখনো কোনো উত্তোলন লেনদেন নেই',
'Only transactions linked to your signed-in account are shown.':'শুধুমাত্র আপনার অ্যাকাউন্টের সঙ্গে যুক্ত লেনদেন এখানে দেখানো হয়।',
'Please sign in to create a deposit request.':'ডিপোজিট অনুরোধ করতে লগইন করুন।','Deposit methods are unavailable.':'ডিপোজিট পদ্ধতি পাওয়া যাচ্ছে না।','Enter an amount within the selected method limits.':'নির্বাচিত পদ্ধতির নির্ধারিত সীমার মধ্যে পরিমাণ লিখুন।',
'Each transaction reference can ONLY be used once to avoid duplicates.':'একই ট্রানজ্যাকশন রেফারেন্স একবারের বেশি ব্যবহার করা যাবে না।',
'Your transfer amount must MATCH the submitted amount.':'আপনার পাঠানো টাকার পরিমাণ জমা দেওয়া পরিমাণের সঙ্গে মিলতে হবে।',
'Please follow the deposit instructions carefully. Your deposit is credited after Admin verification.':'ডিপোজিট নির্দেশনা অনুসরণ করুন। অ্যাডমিন যাচাইয়ের পর আপনার ডিপোজিট যোগ হবে।',
'7 DAY PROTECTED':'৭ দিন সুরক্ষিত','Current payment method':'বর্তমান পেমেন্ট পদ্ধতি','No Bonus':'কোনো বোনাস নেই','Close':'বন্ধ করুন'
};

export function LanguageProvider({children}:{children:ReactNode}){
 const [language,setLanguageState]=useState<Language>('en');
 useEffect(()=>{try{const saved=localStorage.getItem('casino-language');if(saved==='bn'||saved==='en')setLanguageState(saved);}catch{}},[]);
 useEffect(()=>{document.documentElement.lang=language;},[language]);
 const setLanguage=useCallback((next:Language)=>{setLanguageState(next);try{localStorage.setItem('casino-language',next);}catch{}},[]);
 const t=useCallback((value:string)=>language==='bn'?(bn[value]??value):value,[language]);
 const value=useMemo(()=>({language,setLanguage,t}),[language,setLanguage,t]);
 return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
export function useLanguage(){const value=useContext(LanguageContext);if(!value)throw new Error('useLanguage must be used inside LanguageProvider');return value;}
