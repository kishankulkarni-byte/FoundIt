// firebase.js: all database code lives here, so app.js only calls these functions.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js';
import {
  getFirestore, collection, doc, addDoc, updateDoc, onSnapshot,
  query, orderBy, increment, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js';

// Paste YOUR config from Firebase console → Project settings → Your apps → Web app
const firebaseConfig = {
  apiKey: 'AIzaSyAZ2NEnn3pmO8O5DCmJ6OoweoUTTbFsdAw',
  authDomain: 'foundit-68452.firebaseapp.com',
  projectId: 'foundit-68452',
  storageBucket: 'foundit-68452.firebasestorage.app',
  messagingSenderId: '1047729975102',
  appId: '1:1047729975102:web:ff4c3e06b1af6bc035466f'
};

const db = getFirestore(initializeApp(firebaseConfig));
const itemsCol = collection(db, 'items');

// Live listener: calls cb(items) now and again every time ANY device changes the data.
export const watchItems = (cb, onError) =>
  onSnapshot(query(itemsCol, orderBy('createdAt', 'desc')),
    snap => cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    onError);

export const addItem = data =>
  addDoc(itemsCol, { ...data, status: 'open', claims: 0, createdAt: serverTimestamp() });

export const markRecovered = id =>
  updateDoc(doc(db, 'items', id), { status: 'recovered' });

export const addClaim = id =>
  updateDoc(doc(db, 'items', id), { claims: increment(1) });
