<?php
chdir($argv[1]);require 'vendor/autoload.php';$app=require 'bootstrap/app.php';$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
if(!Illuminate\Support\Facades\Schema::hasColumn('stories','interactions')){fwrite(STDERR,"Önce Story 08.2 backend kurulmalı.\n");exit(1);}
echo "Story interactions şeması mevcut. Veriler değiştirilmedi.\n";
