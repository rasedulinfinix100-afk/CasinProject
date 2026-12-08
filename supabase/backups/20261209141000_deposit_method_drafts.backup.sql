-- Seed the four previously displayed payment choices as disabled drafts.
-- They remain unavailable to players until Main Admin adds verified payment instructions
-- and explicitly activates each method. No receiver account or bonus is invented.
INSERT INTO public.deposit_payment_methods(code,name,instructions,min_amount,max_amount,bonus_enabled,bonus_percent,bonus_max_amount,is_active,sort_order)
VALUES
 ('nagad','Nagad','',100,50000,false,0,0,false,1),
 ('bkash','bKash','',100,50000,false,0,0,false,2),
 ('bkash-alt','bKash-','',100,50000,false,0,0,false,3),
 ('upay','upay','',100,50000,false,0,0,false,4)
ON CONFLICT(code) DO NOTHING;
