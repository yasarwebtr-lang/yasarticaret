require('dotenv').config();
const express = require('express');
const path = require('path');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const api = require('./routes/api');
const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.ALLOWED_ORIGIN || true }));
app.use(express.json({limit:'1mb'}));
app.use(morgan('dev'));
app.use('/api', api);
app.use(express.static(path.join(__dirname,'..','public')));
app.use((err,_req,res,_next)=>{
  console.error(err);
  res.status(500).json({error:'Sunucu hatası. Lütfen daha sonra tekrar deneyin.'});
});
const port=process.env.PORT||3000;
app.listen(port,()=>console.log(`YaşarTicaret http://localhost:${port}`));
