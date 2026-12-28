// Kash's 90 day plan, copied from the notebook. Weeks run Monday to Sunday.
export const START='2026-12-28';
export const WEEKS=13;
export const USUAL_SETS=2; // rows shown for each exercise; Add set gives more
export const RUN_PLAN={km:5,fast:315,slow:360}; // pace in seconds per km: 5:15 to 6:00
export const CORE_TARGET=3;

export const MUSCLES={chest:'Chest',shoulders:'Shoulders',biceps:'Biceps',triceps:'Triceps',forearms:'Forearms',traps:'Traps',back:'Back',core:'Core',glutes:'Glutes',quads:'Quads',hamstrings:'Hamstrings',calves:'Calves'};

// timed: logged in seconds instead of reps. body: share of bodyweight lifted on top of any added weight.
export const EXERCISES={
 incline:{name:'Incline chest press',m:['chest']},
 fly:{name:'High to low cable fly',m:['chest']},
 pushup:{name:'Push-ups',m:['chest'],body:.64},
 barcurl:{name:'Straight bar curl',m:['biceps']},
 hammer:{name:'Single arm hammer curl',m:['biceps','forearms']},
 preacher:{name:'Preacher curl',m:['biceps']},
 pullup:{name:'Weighted pull-ups',m:['back'],body:1},
 row:{name:'Rows',m:['back']},
 shrug:{name:'Shrugs',m:['traps']},
 pushdown:{name:'Tricep pushdown',m:['triceps']},
 overhead:{name:'Overhead tricep extension',m:['triceps']},
 katana:{name:'Katana extension',m:['triceps']},
 calf:{name:'Calf raises',m:['calves']},
 squat:{name:'Squats',m:['quads','glutes']},
 bulgarian:{name:'Bulgarian split squat',m:['quads','glutes','hamstrings']},
 iso:{name:'Isometric holds',m:['quads'],timed:true,body:1},
 press:{name:'Shoulder press',m:['shoulders']},
 reardelt:{name:'Rear delts',m:['shoulders']},
 lateral:{name:'Lateral raises',m:['shoulders']},
 farmer:{name:'Farmer walks',m:['forearms','traps'],timed:true}
};

// Keyed by weekday, 0 = Sunday.
export const DAYS={
 1:{title:'Chest and biceps',run:true,ex:['incline','fly','pushup','barcurl','hammer','preacher']},
 2:{title:'Back and triceps',run:false,ex:['pullup','row','shrug','pushdown','overhead','katana']},
 3:{title:'Legs and shoulders',run:true,ex:['calf','squat','bulgarian','iso','press','reardelt','lateral']},
 4:{title:'Rest day',run:false,ex:[]},
 5:{title:'Upper body',run:true,ex:['incline','fly','pullup','pushdown','barcurl','hammer','press','lateral']},
 6:{title:'Lower body',run:true,ex:['calf','squat','bulgarian','farmer','iso']},
 0:{title:'Rest day',run:false,ex:[]}
};
