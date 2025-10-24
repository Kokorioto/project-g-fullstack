const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const pool = require('./db');
const app = express();

dotenv.config();
app.use(cors());
app.use(express.json());

const userRoutes = require('./routes/users');
const productRoutes = require('./routes/products');

app.use('/api/users', userRoutes);
app.use('/api/products', productRoutes);

app.get('/', (req, res) => res.send('Backend Project G funcionando'));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Servidor corriendo en puerto ${PORT}`));
