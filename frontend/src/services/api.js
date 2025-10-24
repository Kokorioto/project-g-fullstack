import axios from 'axios';

const API = axios.create({ baseURL: 'http://localhost:3001/api' });

export const login = (data) => API.post('/users/login', data);
export const register = (data) => API.post('/users/register', data);
export const getProducts = () => API.get('/products');
export const publishProduct = (data) => API.post('/products', data);